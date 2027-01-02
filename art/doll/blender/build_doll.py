"""Builds the Daydaze doll's raw GLBs (body, eyes, hair, outfits, extras), from
MakeHuman's CC0 base. Each part is its own GLB in .cache/out/ (or DOLL_OUT);
scripts/optimize-doll.sh compresses them into public/models/doll/. First and
largest step of the doll pipeline (see art/doll/README.md).

    art/doll/blender/fetch_makehuman.sh
    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py

The rig is Mixamo's 52-bone skeleton (MPFB2's CC0 rig.mixamo.json and its
weights), fitted to the shaped body and re-posed with the mesh to arms down,
plus eye and pony bones on the head. mocap.py bakes Mixamo clips onto it from
the .cache/rig*.blend this script leaves behind. The front of the face gets a planar UV
projection that the client paints makeup onto; the rest of the skin samples a
plain corner of the same texture.

Environment switches (all optional): DOLL_SEX=male builds the man (files get
-m); DOLL_OUT moves the output; DOLL_DETAIL=high builds full-detail parts;
Partial builds for fast iteration: JEWELRY_ONLY, LASHES_ONLY, BODY_ONLY,
SKIN_ONLY, HAIR_ONLY (+HAIR_SKIP_SKIN), OUTFIT_ONLY and OUTFIT_PARTS.

The module is script-style: the shaped mesh, shape keys and re-posed rig are
computed at import time as numpy arrays in MakeHuman space (y up, z forward,
decimeters), then converted to Blender space (z up, meters, front at -Y) by
to_blender. main() runs last and builds the Blender objects.
"""

import json
from types import SimpleNamespace
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import doll_hair  # noqa: E402
import doll_outfits  # noqa: E402
import accessories  # noqa: E402
import carried  # noqa: E402
import eyelashes  # noqa: E402
import eyewear  # noqa: E402
import fitted_hats  # noqa: E402
import jewelry  # noqa: E402
import proxies  # noqa: E402
import skin_detail  # noqa: E402

MH = os.path.join(HERE, ".cache", "mh")
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
# raw exports; scripts/optimize-doll.sh compresses them into public/models/doll/
# (DOLL_OUT moves them, so parallel builds of different parts don't mix)
OUT_DIR = os.environ.get("DOLL_OUT", os.path.join(HERE, ".cache", "out"))

# Women and men are separate dolls: each its own MakeHuman build, skeleton
# and fitted parts. DOLL_SEX=male builds the man, every file suffixed -m
# (body-m.glb, hair-crop-m.glb, ...); the client loads one set per doll.
SEX = os.environ.get("DOLL_SEX", "female")
if SEX not in ("female", "male"):
    raise SystemExit(f"DOLL_SEX must be female or male, not {SEX}")
SUFFIX = "-m" if SEX == "male" else ""
RIG_BLEND = os.path.join(HERE, ".cache", f"rig{SUFFIX}.blend")
# JEWELRY_ONLY=1 builds the body only to fit jewelry, glasses, belts,
# scarves and carried bags to it, and writes nothing else: no body, garments,
# hair, skin detail or rig (jewelry.py, eyewear.py, accessories.py,
# carried.py)
# LASHES_ONLY=1 is the same cut down to the mesh eyelash styles alone
LASHES_ONLY = bool(os.environ.get("LASHES_ONLY"))
JEWELRY_ONLY = bool(os.environ.get("JEWELRY_ONLY")) or LASHES_ONLY

# ------------------------------------------------------------------ MakeHuman


def load_obj():
    """Parses MakeHuman's base.obj into (vertex array, {group name: faces}).

    Face indices are 0-based vertex indices; texture/normal refs are ignored.
    """
    verts, uvs, faces = [], [], {}
    group = None
    with open(os.path.join(MH, "3dobjs", "base.obj")) as f:
        for line in f:
            p = line.split()
            if not p:
                continue
            if p[0] == "v":
                verts.append([float(x) for x in p[1:4]])
            elif p[0] == "vt":
                uvs.append([float(x) for x in p[1:3]])
            elif p[0] == "g":
                group = p[1]
            elif p[0] == "f":
                faces.setdefault(group, []).append(
                    [int(c.split("/")[0]) - 1 for c in p[1:]]
                )
    return np.array(verts), faces


def target(path):
    """Reads a MakeHuman .target file into a (vertices, 3) array of offsets
    (zero where the target does not touch a vertex), in MakeHuman space."""
    d = np.zeros_like(BASE)
    with open(os.path.join(MH, "targets", path)) as f:
        for line in f:
            p = line.split()
            if not p or p[0].startswith("#"):
                continue
            d[int(p[0])] = [float(x) for x in p[1:4]]
    return d


def pair(name):
    """A left and right target pair, e.g. eyes/{s}-eye-scale-incr."""
    return target(name.format(s="l")) + target(name.format(s="r"))


BASE, FACES = load_obj()
UNI = f"macrodetails/universal-{SEX}-young-"
AVG = target(UNI + "averagemuscle-averageweight.target")

# The house look: a young adult woman with glam proportions. Each entry is a
# CC0 target and its weight; tune here, not in the client.
SHAPE = [
    (AVG, 1.0),
    (target("macrodetails/african-female-young.target"), 1 / 3),
    (target("macrodetails/asian-female-young.target"), 1 / 3),
    (target("macrodetails/caucasian-female-young.target"), 1 / 3),
    (
        target(
            "macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions.target"
        ),
        1.0,
    ),
    (
        target(
            "macrodetails/height/female-young-averagemuscle-averageweight-maxheight.target"
        ),
        0.2,
    ),
    (
        target(
            "breast/female-young-averagemuscle-averageweight-maxcup-averagefirmness.target"
        ),
        0.3,
    ),
    (target("bodyshapes/bodyshapes-elvs-fem-neat-hourglass.target"), 0.35),
    # a woman's build, not an athlete's: softer muscle, softer arms, wider
    # hips, fuller bum and thighs, a lifted bust. The shoulders keep a real
    # width (joints ~0.33 m apart, not 0.29: narrowing them made the neck look
    # long and the head look pinned on), and the neck is a touch shorter.
    (target("macrodetails/universal-female-young-minmuscle-averageweight.target") - AVG, 0.5),
    (target("torso/torso-vshape-incr.target"), 0.25),
    (target("neck/neck-scale-vert-decr.target"), 0.3),
    (pair("armslegs/{s}-upperarm-muscle-decr.target"), 0.5),
    (pair("armslegs/{s}-upperarm-shoulder-muscle-decr.target"), 0.2),
    (pair("armslegs/{s}-lowerarm-muscle-decr.target"), 0.5),
    (target("hip/hip-scale-horiz-incr.target"), 0.08),
    (target("buttocks/buttocks-volume-incr.target"), 0.25),
    (pair("armslegs/{s}-upperleg-fat-incr.target"), 0.1),
    (pair("armslegs/{s}-upperleg-muscle-decr.target"), 0.4),
    (target("breast/breast-volume-vert-up.target"), 0.15),
    (target("hip/hip-waist-up.target"), 0.15),
    (target("stomach/stomach-tone-incr.target"), 0.15),
    (pair("eyes/{s}-eye-scale-incr.target"), 0.15),
    (pair("eyes/{s}-eye-bag-decr.target"), 0.6),
    # Relaxed almond eyes; pronounced lift remains an optional face preset.
    (pair("eyes/{s}-eye-corner2-up.target"), 0.12),
    (pair("eyes/{s}-eye-height2-incr.target"), 0.05),
    (target("nose/nose-volume-decr.target"), 0.1),
    (target("nose/nose-point-width-decr.target"), 0.15),
    (target("nose/nose-point-up.target"), 0.15),
    # natural fullness; the Lip fullness slider and the Full preset add more
    (target("mouth/mouth-upperlip-volume-incr.target"), 0.15),
    (target("mouth/mouth-lowerlip-volume-incr.target"), 0.1),
    (target("mouth/mouth-cupidsbow-incr.target"), 0.5),
    (target("mouth/mouth-scale-horiz-decr.target"), 0.1),
    (pair("cheek/{s}-cheek-bones-incr.target"), 0.2),
    (target("chin/chin-prominent-decr.target"), 0.15),
    (target("head/head-oval.target"), 0.45),
    (target("head/head-fat-decr.target"), 0.05),
    (target("neck/neck-scale-horiz-decr.target"), 0.6),
    # Preserve a natural nose bridge and jaw instead of stacking reductions.
    (target("nose/nose-scale-horiz-decr.target"), 0.05),
    (target("nose/nose-scale-vert-decr.target"), 0.05),
    (target("nose/nose-scale-depth-decr.target"), 0.05),
    (target("nose/nose-nostrils-width-decr.target"), 0.05),
    (target("nose/nose-width1-decr.target"), 0.05),
    (target("nose/nose-width2-decr.target"), 0.05),
    (target("chin/chin-width-decr.target"), 0.1),
    (target("chin/chin-height-decr.target"), 0.15),
    (target("chin/chin-triangle.target"), 0.0),
    (target("head/head-invertedtriangular.target"), 0.2),
    (target("head/head-age-decr.target"), 0.2),
    (pair("cheek/{s}-cheek-volume-decr.target"), 0.0),
    (pair("cheek/{s}-cheek-inner-decr.target"), 0.0),
    (target("mouth/mouth-upperlip-ext-up.target"), 0.0),
    (target("mouth/mouth-lowerlip-height-incr.target"), 0.0),
    (target("mouth/mouth-angles-up.target"), 0.25),
    (pair("eyes/{s}-eye-height1-incr.target"), 0.0),
    (pair("eyes/{s}-eye-eyefold-up.target"), 0.0),
]
if SEX == "male":
    # the house man: an average young man of the three races, ideal
    # proportions, a little muscle, and the doll's slightly larger eyes
    SHAPE = [
        (AVG, 1.0),
        (target("macrodetails/african-male-young.target"), 1 / 3),
        (target("macrodetails/asian-male-young.target"), 1 / 3),
        (target("macrodetails/caucasian-male-young.target"), 1 / 3),
        (
            target(
                "macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions.target"
            ),
            1.0,
        ),
        (target(UNI + "maxmuscle-averageweight.target") - AVG, 0.25),
        (pair("eyes/{s}-eye-scale-incr.target"), 0.1),
        (pair("eyes/{s}-eye-bag-decr.target"), 0.6),
        (pair("cheek/{s}-cheek-bones-incr.target"), 0.2),
    ]
P = BASE + sum(t * w for t, w in SHAPE)


def _centre(group):
    """Mean position of a base-mesh face group's vertices on the shaped mesh."""
    return P[sorted({i for f in FACES[group] for i in f})].mean(axis=0)


def _falloff(points, centre, radius):
    """1 at the center easing to 0 at `radius` (MakeHuman decimetres)."""
    d = np.linalg.norm(points - centre, axis=1) / radius
    t = np.clip(1 - d, 0, 1)
    return t * t * (3 - 2 * t)


def refine(P):
    """Gentle refinements sculpted straight onto the shaped mesh with smooth
    falloffs, where stacking MakeHuman targets turns uncanny: slightly fuller
    lips, a finer nose and a softly tapered jaw. MakeHuman space: y up,
    z forward."""
    P = P.copy()
    lips = np.abs(target("mouth/mouth-upperlip-volume-incr.target")).sum(1) + np.abs(
        target("mouth/mouth-lowerlip-volume-incr.target")
    ).sum(1)
    mouth = P[lips > lips.max() * 0.2].mean(axis=0)
    w = _falloff(P, mouth, 0.45)[:, None]
    P = P + (P - mouth) * np.array([0.04, 0.05, 0.0]) * w
    nose_w = np.abs(target("nose/nose-volume-decr.target")).sum(1)
    nose = P[nose_w > nose_w.max() * 0.3].mean(axis=0)
    w = _falloff(P, nose, 0.42)[:, None]
    P = P + (P - nose) * -0.02 * w
    # taper the lower face from the mouth down to the chin
    below = np.clip((mouth[1] - P[:, 1]) / 0.55, 0, 1) * _falloff(P, mouth, 1.1)
    P[:, 0] = P[:, 0] - (P[:, 0] - mouth[0]) * 0.08 * below
    return P


# the lip and nose refinements are the house woman's
if SEX == "female":
    P = refine(P)

def _eye_spacing():
    """MakeHuman has no sideways eye target: move the skin around each eye
    outward (+x for the left eye), so +1 sets the eyes wider and -1 closer.
    Everything within 3 cm of the eye (lids, lashes) moves rigidly, and
    build_eyes gives the eyeballs the skin's shift."""
    out = np.zeros_like(P)
    for side, sign in (("l", 1.0), ("r", -1.0)):
        eye = sorted({i for f in FACES[f"helper-{side}-eye"] for i in f})
        # rigid within 3 cm (lids, lashes, the helper eyeball), easing out to 8
        d = np.linalg.norm(P - P[eye].mean(axis=0), axis=1)
        t = np.clip((d - 0.3) / 0.5, 0, 1)
        out[:, 0] += sign * 0.06 * (1 - t * t * (3 - 2 * t))
    return out


# Shape keys the client drives. Face sliders run -1..1, so a negative influence
# undoes the target; body keys run 0..1. MakeHuman ships only one direction of
# several targets (head width, cheek volume, forehead height), so those keys
# are the negated "decr" target: +1 widens, fills out or lengthens.
KEYS = {
    "eyeSize": pair("eyes/{s}-eye-scale-incr.target") * 0.8,
    "eyeTilt": pair("eyes/{s}-eye-corner2-up.target") * 0.8,
    "nose": target("nose/nose-scale-horiz-incr.target") * 0.8,
    "noseLength": -target("nose/nose-scale-vert-decr.target") * 0.65,
    "noseBridge": target("nose/nose-hump-incr.target") * 0.65,
    "noseTip": target("nose/nose-point-up.target") * 0.65,
    "mouthWidth": target("mouth/mouth-scale-horiz-incr.target") * 0.65,
    "chinHeight": -target("chin/chin-height-decr.target") * 0.65,
    "chinDepth": -target("chin/chin-prominent-decr.target") * 0.65,
    "faceWidth": -target("head/head-scale-horiz-decr.target") * 0.5,
    "lipCorners": target("mouth/mouth-angles-up.target"),
    "upperLip": target("mouth/mouth-upperlip-volume-incr.target"),
    "lowerLip": target("mouth/mouth-lowerlip-volume-incr.target"),
    "eyeSpacing": _eye_spacing(),
    "eyeHeight": pair("eyes/{s}-eye-trans-up.target") * 0.7,
    "foreheadHeight": -target("forehead/forehead-scale-vert-decr.target") * 0.65,
    "cheekFullness": -pair("cheek/{s}-cheek-volume-decr.target") * 0.7,
    "lips": (
        target("mouth/mouth-upperlip-volume-incr.target")
        + target("mouth/mouth-lowerlip-volume-incr.target")
    )
    * 0.7,
    "cheeks": pair("cheek/{s}-cheek-bones-incr.target") * 0.8,
    "jaw": target("chin/chin-width-incr.target") * 0.8,
    "curvy": (target(UNI + "averagemuscle-maxweight.target") - AVG) * 0.4
    + (
        target("bodyshapes/bodyshapes-elvs-fem-full-hourglass.target") * 0.4
        + target("buttocks/buttocks-volume-incr.target") * 0.3
        + target("hip/hip-scale-horiz-incr.target") * 0.15
        if SEX == "female"
        else 0
    ),
    "slim": (target(UNI + "averagemuscle-minweight.target") - AVG) * 0.6
    + (
        target("bodyshapes/bodyshapes-elvs-fem-lean-column.target") * 0.4
        if SEX == "female"
        else 0
    ),
    "athletic": (target(UNI + "maxmuscle-averageweight.target") - AVG) * 0.6,
    # plus-size: the full-weight macro target pushed past 1, with a fuller
    # belly, upper arms, thighs, calves, hips, seat, double chin and back;
    # every outfit and hair carries the key like the other figures
    "plus": (target(UNI + "averagemuscle-maxweight.target") - AVG) * 1.3
    + target("stomach/stomach-pregnant-incr.target") * 0.4
    + pair("armslegs/{s}-upperarm-fat-incr.target") * 0.9
    + pair("armslegs/{s}-upperleg-fat-incr.target") * 0.9
    + pair("armslegs/{s}-lowerleg-fat-incr.target") * 0.5
    + target("neck/neck-double-incr.target") * 0.6
    + target("torso/torso-scale-depth-incr.target") * 0.35
    + target("hip/hip-scale-horiz-incr.target") * 0.4
    + target("buttocks/buttocks-volume-incr.target") * 0.4,
    "blink": target("expression/units/caucasian/eye-left-closure.target")
    + target("expression/units/caucasian/eye-right-closure.target"),
    "smile": target("expression/units/caucasian/mouth-corner-puller.target") * 0.5,
    # gurning (molly's jaw clench, cocaine's in part): lips drawn back and
    # pressed tight over a set jaw; the client pulses it as grinding
    "gurn": target("expression/units/caucasian/mouth-retraction.target") * 0.8
    + target("expression/units/caucasian/mouth-compression.target") * 0.5,
}



SKEL = json.load(open(os.path.join(MH, "rigs", "default.mhskel")))


def bone_head(b):
    """A MakeHuman skeleton bone's head on the shaped mesh, as a landmark."""
    return P[SKEL["joints"][SKEL["bones"][b]["head"]]].mean(axis=0)


# --------------------------------------------------------------- the rig

# The skeleton is Mixamo's: MPFB2's CC0 rig.mixamo.json, 52 bones named
# mixamorig:*, with their skin weights for this same base mesh
# (weights.mixamo.json), so Mixamo clips retarget bone for bone (mocap.py).
# Bones sit on the shaped body: each end is the centroid of a MakeHuman joint
# cube (or of a vertex pair), not the rig file's default position. Three
# extras ride the head: the eyes, for gaze, and the pony, for a tail's sway.
MIX = json.load(open(os.path.join(MH, "rigs", "rig.mixamo.json")))["bones"]
MIXW = json.load(open(os.path.join(MH, "rigs", "weights.mixamo.json")))["weights"]
HEAD = "mixamorig:Head"
EXTRA = ["lEye", "rEye", "pony"]
BONES = list(MIX) + EXTRA
PARENT = {b: (MIX[b]["parent"] or None) for b in MIX}
PARENT.update({b: HEAD for b in EXTRA})

N = len(P)
W = np.zeros((N, len(BONES)))
for _bone, _pairs in MIXW.items():
    _bi = BONES.index(_bone)
    for vi, w in _pairs:
        W[vi, _bi] += w
W[W.sum(axis=1) == 0, BONES.index("mixamorig:Hips")] = 1
W /= W.sum(axis=1, keepdims=True)


def side_bones(S):
    """`S` "Left" or "Right": that side's arm and leg bones, by part."""
    return {
        "arm": f"mixamorig:{S}Arm",
        "fore": f"mixamorig:{S}ForeArm",
        "hand": [b for b in MIX if b.startswith(f"mixamorig:{S}Hand")],
        "leg": f"mixamorig:{S}UpLeg",
        "shin": f"mixamorig:{S}Leg",
        "foot": [f"mixamorig:{S}Foot", f"mixamorig:{S}ToeBase"],
    }


# The old 13-joint names the hair and outfit builders still speak, as the
# Mixamo bones under each (a group's weight sums its bones' columns).
GROUPS = {"head": [HEAD]}
for _s, _S in (("l", "Left"), ("r", "Right")):
    _sb = side_bones(_S)
    GROUPS.update(
        {
            _s + "Arm": [_sb["arm"]],
            _s + "Fore": [_sb["fore"]] + _sb["hand"],
            _s + "Leg": [_sb["leg"]],
            _s + "Shin": [_sb["shin"]],
            _s + "Foot": _sb["foot"],
        }
    )


def weight(group):
    """Per base vertex, the summed weight of a GROUPS entry."""
    return W[:, [BONES.index(b) for b in GROUPS[group]]].sum(axis=1)


def rig_point(end):
    """A rig.mixamo.json bone end on the shaped mesh (MakeHuman space)."""
    if end["strategy"] == "CUBE":
        return P[sorted({i for f in FACES[end["cube_name"]] for i in f})].mean(axis=0)
    return P[end["vertex_indices"]].mean(axis=0)


# bone ends before re-posing; repose() moves them with their bones
ENDS = {b: [rig_point(MIX[b]["head"]), rig_point(MIX[b]["tail"])] for b in MIX}
ENDS_A = {b: [p.copy() for p in e] for b, e in ENDS.items()}

# Landmarks the hair and outfit builders place things by (MakeHuman's own
# skeleton joints), under the old joint names.
J = {
    "body": np.zeros(3),
    "head": bone_head("neck01") * 0.4 + bone_head("neck03") * 0.6,
    "lEye": bone_head("eye.L"),
    "rEye": bone_head("eye.R"),
}
for s, S in (("l", "L"), ("r", "R")):
    J[s + "Arm"] = bone_head(f"upperarm01.{S}")
    J[s + "Fore"] = bone_head(f"lowerarm01.{S}")
    J[s + "Leg"] = bone_head(f"upperleg02.{S}")
    J[s + "Shin"] = bone_head(f"lowerleg01.{S}")
    J[s + "Foot"] = bone_head(f"foot.{S}")

# Closet face presets (FACE_PRESETS in src/game/avatar/look.ts): one key each, at 1
# when picked. The default of each group (almond eyes, straight nose, natural
# lips, oval face) is the base mesh and has no key.
KEYS.update(
    {
        "eye_round": pair("eyes/{s}-eye-height1-incr.target") * 0.6
        + pair("eyes/{s}-eye-height2-incr.target") * 0.5,
        "eye_hooded": pair("eyes/{s}-eye-eyefold-down.target") * 0.7
        + pair("eyes/{s}-eye-height2-decr.target") * 0.3,
        "eye_upturned": pair("eyes/{s}-eye-corner2-up.target") * 0.8,
        "eye_downturned": pair("eyes/{s}-eye-corner2-down.target") * 0.7,
        "eye_narrow": -pair("eyes/{s}-eye-height1-incr.target") * 0.35
        + pair("eyes/{s}-eye-height2-decr.target") * 0.4,
        "eye_open": pair("eyes/{s}-eye-height1-incr.target") * 0.4
        + pair("eyes/{s}-eye-height2-incr.target") * 0.25
        + pair("eyes/{s}-eye-eyefold-up.target") * 0.4,
        "eye_soft-almond": pair("eyes/{s}-eye-corner2-up.target") * 0.3
        + pair("eyes/{s}-eye-height2-decr.target") * 0.18
        + pair("eyes/{s}-eye-eyefold-up.target") * 0.2,
        "nose_button": target("nose/nose-point-up.target") * 0.6
        + target("nose/nose-scale-vert-decr.target") * 0.4
        + target("nose/nose-volume-decr.target") * 0.3,
        "nose_narrow": target("nose/nose-width1-decr.target") * 0.6
        + target("nose/nose-width2-decr.target") * 0.6
        + target("nose/nose-width3-decr.target") * 0.6
        + target("nose/nose-scale-horiz-decr.target") * 0.4,
        "nose_wide": target("nose/nose-scale-horiz-incr.target") * 0.6
        + target("nose/nose-nostrils-width-incr.target") * 0.5
        + target("nose/nose-flaring-incr.target") * 0.3,
        "nose_roman": target("nose/nose-hump-incr.target") * 0.6
        + target("nose/nose-point-down.target") * 0.3,
        "lips_full": target("mouth/mouth-upperlip-volume-incr.target") * 0.6
        + target("mouth/mouth-lowerlip-volume-incr.target") * 0.55,
        "lips_thin": target("mouth/mouth-upperlip-volume-decr.target") * 0.5
        + target("mouth/mouth-lowerlip-volume-decr.target") * 0.5,
        "lips_heart": target("mouth/mouth-cupidsbow-incr.target") * 0.8
        + target("mouth/mouth-upperlip-volume-incr.target") * 0.35
        + target("mouth/mouth-scale-horiz-decr.target") * 0.3,
        "lips_wide": target("mouth/mouth-scale-horiz-incr.target") * 0.6,
        "lips_rounded": -target("mouth/mouth-cupidsbow-incr.target") * 0.35
        + target("mouth/mouth-upperlip-volume-incr.target") * 0.25
        + target("mouth/mouth-lowerlip-volume-incr.target") * 0.3
        + target("mouth/mouth-scale-horiz-decr.target") * 0.2,
        "lips_cupid": target("mouth/mouth-cupidsbow-incr.target") * 0.65
        + target("mouth/mouth-upperlip-volume-incr.target") * 0.15,
        "lips_top-full": target("mouth/mouth-upperlip-volume-incr.target") * 0.7
        + target("mouth/mouth-lowerlip-volume-incr.target") * 0.1,
        "lips_bottom-full": target("mouth/mouth-lowerlip-volume-incr.target") * 0.7
        + target("mouth/mouth-upperlip-volume-incr.target") * 0.1,
        "face_round": target("head/head-round.target") * 0.6
        + target("head/head-fat-incr.target") * 0.3,
        "face_heart": target("head/head-invertedtriangular.target") * 0.6
        + target("chin/chin-width-decr.target") * 0.4,
        "face_square": target("head/head-square.target") * 0.6
        + target("chin/chin-width-incr.target") * 0.3,
        "face_diamond": target("head/head-diamond.target") * 0.6,
    }
)

# Closet body sliders (src/game/avatar/body.ts): bust, hips and waist keys, driven
# -1..1 by the client. The waist key is the hip-width target masked to a band
# around the natural waist, so it narrows or widens only the middle.
_hip_y = J["lLeg"][1]
_shoulder_y = J["lArm"][1]
_waist_y = _hip_y + 0.35 * (_shoulder_y - _hip_y)
_band = 0.12 * (_shoulder_y - _hip_y)
_waist_mask = np.exp(-(((P[:, 1] - _waist_y) / _band) ** 2))[:, None]
# a man's chest takes no bust key
if SEX == "female":
    KEYS["bust"] = target(
        "breast/female-young-averagemuscle-averageweight-maxcup-averagefirmness.target"
    ) * 0.7
KEYS["hips"] = (
    target("hip/hip-scale-horiz-incr.target") * 0.6
    + target("buttocks/buttocks-volume-incr.target") * 0.6
)
KEYS["waist"] = target("hip/hip-scale-horiz-incr.target") * 1.4 * _waist_mask

# ------------------------------------------------------------- re-posing


def rot_between(a, b):
    """3x3 rotation taking direction a onto direction b (Rodrigues' formula);
    identity when they are already parallel."""
    a = a / np.linalg.norm(a)
    b = b / np.linalg.norm(b)
    v = np.cross(a, b)
    c = float(np.dot(a, b))
    if np.linalg.norm(v) < 1e-9:
        return np.eye(3)
    vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + vx + vx @ vx * (1 / (1 + c))


def about(R, pivot):
    """4x4 rotating about a pivot point."""
    M = np.eye(4)
    M[:3, :3] = R
    M[:3, 3] = pivot - R @ pivot
    return M


def repose():
    """Arms down by the sides and legs together, from MakeHuman's A-pose.
    Moves the mesh (skinned by the Mixamo weights), the shape keys, the bone
    ends and the landmarks; returns each bone's rotation (MakeHuman space),
    which turns its rest frame too."""
    global P
    # T: per-bone 4x4 transform from A-pose to the lowered rest pose
    T = {b: np.eye(4) for b in BONES}
    for s, S in (("l", "Left"), ("r", "Right")):
        sign = 1 if s == "l" else -1
        sb = side_bones(S)
        sh, el, wr = ENDS[sb["arm"]][0], ENDS[sb["fore"]][0], ENDS[sb["fore"]][1]
        # straighten the elbow, then swing the whole arm down
        Rf = rot_between(wr - el, el - sh)
        fore = about(Rf, el)
        wr2 = (fore @ np.append(wr, 1))[:3]
        # a little out from the hips, so hands clear the curves
        down = np.array([sign * 0.3, -1.0, 0.04])
        Ra = rot_between(wr2 - sh, down)
        arm = about(Ra, sh)
        T[sb["arm"]] = arm
        for b in [sb["fore"]] + sb["hand"]:
            T[b] = arm @ fore
        hip, ankle = ENDS[sb["leg"]][0], ENDS[sb["foot"][0]][0]
        legdown = np.array([sign * 0.035, -1.0, 0.0])
        leg = about(rot_between(ankle - hip, legdown), hip)
        for b in [sb["leg"], sb["shin"]] + sb["foot"]:
            T[b] = leg
        # the old joint names ride the same bones
        J[s + "Arm"] = (arm @ np.append(J[s + "Arm"], 1))[:3]
        J[s + "Fore"] = ((arm @ fore) @ np.append(J[s + "Fore"], 1))[:3]
        for j in ("Leg", "Shin", "Foot"):
            J[s + j] = (leg @ np.append(J[s + j], 1))[:3]
    # linear blend skinning of the mesh and keys by the Mixamo weights
    M = np.stack([T[b] for b in BONES])  # B x 4 x 4
    blend = np.einsum("nb,bij->nij", W, M)
    P = np.einsum("nij,nj->ni", blend[:, :3, :3], P) + blend[:, :3, 3]
    for k in KEYS:
        KEYS[k] = np.einsum("nij,nj->ni", blend[:, :3, :3], KEYS[k])
    for b in MIX:
        ENDS[b] = [(T[b] @ np.append(p, 1))[:3] for p in ENDS[b]]
    return {b: T[b][:3, :3] for b in MIX}


TURN = repose()


def foot_pose(path):
    """Carry a MakeHuman foot target into the doll's legs-together rest pose."""
    delta = target(path)
    for side, select in (("Left", P[:, 0] > 0), ("Right", P[:, 0] <= 0)):
        delta[select] = delta[select] @ TURN[f"mixamorig:{side}Foot"].T
    return delta

# MakeHuman is Y-up in decimetres; Blender is Z-up in meters, front at -Y.
_body_y = P[sorted({i for f in FACES["body"] for i in f})][:, 1]
GROUND = _body_y.min()
# meters, barefoot; heels add about 7 cm
# (the doll is shaped barefoot at this height before shoes add theirs)
HEIGHT = 1.78 if SEX == "male" else 1.66
SCALE = HEIGHT / (_body_y.max() - GROUND)


def to_blender(a, offset=True):
    """MakeHuman points (or deltas, with offset=False) to Blender space.

    Swaps axes (x, -z, y), lowers the soles to z=0 when `offset`, and scales
    to HEIGHT meters. Deltas must skip the offset: they are not positions.
    """
    a = np.atleast_2d(a)
    out = np.stack([a[:, 0], -a[:, 2], a[:, 1] - (GROUND if offset else 0)], 1)
    return out * SCALE


PB = to_blender(P)
KB = {k: to_blender(d, offset=False) for k, d in KEYS.items()}
JB = {b: to_blender(p)[0] for b, p in J.items()}
JB["body"] = np.zeros(3)
JB["pony"] = JB["head"] + np.array([0, 0.09, 0.2])


def eye_sphere(group):
    """(center, mean radius) in Blender space of an eye helper group."""
    pts = to_blender(P[sorted({i for f in FACES[group] for i in f})])
    c = pts.mean(0)
    return c, float(np.linalg.norm(pts - c, axis=1).mean())


EYE = {"lEye": eye_sphere("helper-l-eye"), "rEye": eye_sphere("helper-r-eye")}
JB["lEye"], JB["rEye"] = EYE["lEye"][0], EYE["rEye"][0]

# ------------------------------------------------------------ the meshes


def reset():
    """Empties the Blender scene (no default cube, camera or light)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def new_object(name, verts, faces, mat_slots=()):
    """Links a new mesh object built from raw vertices and faces, with the
    named materials in order as its slots."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for m in mat_slots:
        me.materials.append(material(m))
    return ob


# Distinct colors keep glTF optimizers from merging the materials into one;
# the client swaps every material by name anyway.
COLOURS = {
    "skin": (0.8, 0.6, 0.5, 1),
    "lashes": (0.02, 0.01, 0.01, 1),
    "eye": (0.95, 0.95, 0.95, 1),
    "cornea": (1, 1, 1, 0.1),
}


def material(name):
    """The material called `name`, created on first use (COLORS gives some a
    base color)."""
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
        if name in COLOURS:
            m.use_nodes = True
            bsdf = m.node_tree.nodes["Principled BSDF"]
            bsdf.inputs["Base Color"].default_value = COLOURS[name]
            bsdf.inputs["Alpha"].default_value = COLOURS[name][3]
    return m


def build_body():
    """The skin mesh: body faces plus lash cards, one object for shared keys."""
    faces = FACES["body"]
    used = sorted({i for f in faces for i in f})
    remap = {old: new for new, old in enumerate(used)}
    verts = PB[used]
    fl = [[remap[i] for i in f] for f in faces]
    ob = new_object("Body", verts, fl, ["skin", "lashes"])
    src = np.array(used)
    lash_src = add_lashes(ob, src)
    src = np.concatenate([src, lash_src])
    global BODY_SRC
    BODY_SRC = src
    face_uvs(ob, src)
    global MARKS
    # a jewelry-only build writes nothing but jewelry: no face masks either
    MARKS = {}
    skip_skin = JEWELRY_ONLY or (os.environ.get("HAIR_ONLY") and os.environ.get("HAIR_SKIP_SKIN"))
    if not skip_skin:
        print("Baking face masks", flush=True)
        MARKS = face_maps(ob, src)
    if not skip_skin:
        print("Baking skin detail", flush=True)
        skin_detail.bake(ob, os.path.join(MH, "3dobjs", "base.obj"),
                         os.path.join(HERE, ".cache", "skin-detail-source.png"),
                         os.path.join(ROOT, "public", "models", f"doll-skin-detail{SUFFIX}.png"), MARKS)
    print("Binding body and face shapes", flush=True)
    weights(ob, src)
    shape_keys(ob, src)
    return ob


def lid_line(group, upper, bins=12):
    """A smooth lid-margin polyline from MakeHuman's lash helper strip, which
    sits on the margin: per x bin, the helper verts nearest the opening.
    Runs inner corner -> outer corner."""
    pts = to_blender(P[sorted({i for f in FACES[group] for i in f})])
    outward = 1 if pts[:, 0].mean() > 0 else -1
    xs = pts[:, 0] * outward
    edges = np.linspace(xs.min(), xs.max() + 1e-9, bins + 1)
    line = []
    for lo, hi in zip(edges[:-1], edges[1:]):
        sel = pts[(xs >= lo) & (xs < hi)]
        if not len(sel):
            continue
        z = sel[:, 2]
        near = sel[z <= np.quantile(z, 0.35)] if upper else sel[z >= np.quantile(z, 0.65)]
        line.append(near.mean(0))
    return np.array(line)


LASH_LEN = 0.0105  # meters: full length of the longest lash card
LIDS = {}  # eye name -> (upper, lower) lid polylines, filled by add_lashes
LASH_BASE = 10**9  # index of the first lash vertex on the body, set by add_lashes
# each lash card is a strip of ROWS quads from root to tip, bending from
# LASH_CURL[0] above the horizon at the root to LASH_CURL[1] at the tip
LASH_ROWS = 3
LASH_CURL = (math.radians(20), math.radians(76))
# a second, shorter card just behind the first, its strands offset half a
# strand so they fill the gaps: a full lash line from the front
LASH_LAYERS = ((0.0, 1.0, 0.0), (0.00035, 0.8, 0.5 / 120))


def smooth_lid(line, n=20):
    """A lid polyline refit as a smooth arch: per-bin means zigzag, and the
    zigzag folded the lash card. Quartic in the outward x, n points."""
    xs = line[:, 0]
    x = np.linspace(xs[0], xs[-1], n)
    fit = [np.polyval(np.polyfit(xs, line[:, i], 4), x) for i in (1, 2)]
    return np.stack([x, fit[0], fit[1]], axis=1)


def add_lashes(ob, src):
    """Upper-lid lash cards along each eye opening: two staggered layers of
    strips that leave the lid nearly level and curl up, the outer lashes
    longer and flicked out, so the strands read from the front and the side."""
    global LASH_BASE
    me = ob.data
    co = np.array([v.co[:] for v in me.vertices])
    new_v, new_f, new_src, uvs = [], [], [], []
    n0 = LASH_BASE = len(co)
    up = np.array([0.0, 0.0, 1.0])
    for eye in ("lEye", "rEye"):
        c = JB[eye]
        side = "l" if eye == "lEye" else "r"
        upper = lid_line(f"helper-{side}-eyelashes-2", True)
        lower = lid_line(f"helper-{side}-eyelashes-1", False)
        outward = 1 if c[0] > 0 else -1
        LIDS[eye] = (upper, lower)
        lid = smooth_lid(upper)
        seg = np.linalg.norm(np.diff(lid, axis=0), axis=1)
        along = np.concatenate([[0], np.cumsum(seg)]) / seg.sum()
        for back, scale, du in LASH_LAYERS:
            base = len(new_v) + n0
            for k, p in enumerate(lid):
                t = along[k]
                # level "forward": away from the eyeball's center, flattened
                radial = p - c
                radial /= np.linalg.norm(radial)
                fwd = radial * np.array([1, 1, 0])
                fwd /= np.linalg.norm(fwd)
                # the helper strip rides the top of the lid's edge: drop the
                # roots onto the opening, or skin shows between lash and lid
                root = p - radial * (0.0004 + back) + up * (back - 0.0006)
                # the inner corner's lashes fade to nothing, or the corner's
                # first strands float clear of the lid
                taper = min(1.0, t / 0.12) ** 0.7
                length = LASH_LEN * scale * taper * (0.55 + 0.65 * t**1.2) / LASH_ROWS
                # lash verts ride their nearest skin vert's weights and keys
                mi = src[np.linalg.norm(co - p, axis=1).argmin()]
                q = root
                for r in range(LASH_ROWS + 1):
                    if r:
                        a = LASH_CURL[0] + (LASH_CURL[1] - LASH_CURL[0]) * (r - 0.5) / LASH_ROWS
                        # the outer third flicks out toward the temple
                        d = fwd * math.cos(a) + up * math.sin(a)
                        d = d + np.array([outward * 0.45 * t**2, 0, 0])
                        q = q + d / np.linalg.norm(d) * length
                    new_v.append(q.copy())
                    new_src.append(mi)
                    uvs.append((min(1.0, t + du), r / LASH_ROWS))
            row = LASH_ROWS + 1
            for k in range(len(lid) - 1):
                for r in range(LASH_ROWS):
                    a = base + row * k + r
                    new_f.append((a, a + row, a + row + 1, a + 1))
    bm = bmesh.new()
    bm.from_mesh(me)
    bverts = [bm.verts.new(v) for v in new_v]
    bm.verts.ensure_lookup_table()
    uv = bm.loops.layers.uv.verify()
    for f in new_f:
        face = bm.faces.new([bverts[i - n0] for i in f])
        face.material_index = 1
        for loop in face.loops:
            loop[uv].uv = uvs[bverts.index(loop.vert)]
    bm.to_mesh(me)
    bm.free()
    ob["lashUv"] = True
    return np.array(new_src)


def face_uvs(ob, src, head=None):
    """Front-of-face faces get a planar UV (x, z); everything else samples a
    plain-skin corner. The bounds go to the client as `faceRect`. `head` is
    each vertex's head-bone weight (default: from the base mesh via src)."""
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uv = me.uv_layers.active.data
    co = np.array([v.co[:] for v in me.vertices])
    if head is None:
        head = weight("head")[src]
    eye = (JB["lEye"] + JB["rEye"]) / 2
    half = 0.105
    cx, cz = 0.0, eye[2] - 0.035
    x0, z0 = cx - half, cz - half
    size = 2 * half
    for poly in me.polygons:
        if poly.material_index != 0:
            continue
        idx = list(poly.vertices)
        n = poly.normal
        front = (
            all(head[i] > 0.98 for i in idx)
            and -n.y > 0.25
            and all(co[i][1] < eye[1] + 0.035 for i in idx)
        )
        for li in poly.loop_indices:
            p = co[me.loops[li].vertex_index]
            uv[li].uv = (
                ((p[0] - x0) / size, (p[2] - z0) / size)
                if front
                else (0.004, 0.004)
            )
    ob["faceRect"] = [x0, z0, size]


MASK_RES = 512  # pixels per side of the baked face mask (doll-face.png)
MASK_OUT = os.path.join(ROOT, "public", "models", f"doll-face{SUFFIX}.png")


def to_canvas(p, rect):
    """Blender point -> face canvas (0..1, y down), as the client paints."""
    x0, z0, size = rect
    return [(p[0] - x0) / size, 1 - (p[2] - z0) / size]


def raster(ob, values):
    """Rasterizes per-vertex values over the front-of-face UVs."""
    img = np.zeros((MASK_RES, MASK_RES))
    me = ob.data
    uvl = me.uv_layers.active.data
    ys, xs = np.mgrid[0:MASK_RES, 0:MASK_RES] + 0.5
    for poly in me.polygons:
        if poly.material_index:
            continue
        li = list(poly.loop_indices)
        uv = np.array([uvl[i].uv[:] for i in li])
        if np.allclose(uv[0], 0.004):
            continue
        val = np.array([values[me.loops[i].vertex_index] for i in li])
        if val.max() <= 0:
            continue
        px = np.stack([uv[:, 0] * MASK_RES, (1 - uv[:, 1]) * MASK_RES], 1)
        for a, b, c in [(0, k, k + 1) for k in range(1, len(li) - 1)]:
            x_lo, x_hi = int(max(0, min(px[[a, b, c], 0]))), int(min(MASK_RES - 1, max(px[[a, b, c], 0]) + 1))
            y_lo, y_hi = int(max(0, min(px[[a, b, c], 1]))), int(min(MASK_RES - 1, max(px[[a, b, c], 1]) + 1))
            X = xs[y_lo : y_hi + 1, x_lo : x_hi + 1]
            Y = ys[y_lo : y_hi + 1, x_lo : x_hi + 1]
            (x1, y1), (x2, y2), (x3, y3) = px[a], px[b], px[c]
            den = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3)
            if abs(den) < 1e-12:
                continue
            l1 = ((y2 - y3) * (X - x3) + (x3 - x2) * (Y - y3)) / den
            l2 = ((y3 - y1) * (X - x3) + (x1 - x3) * (Y - y3)) / den
            l3 = 1 - l1 - l2
            inside = (l1 >= -0.01) & (l2 >= -0.01) & (l3 >= -0.01)
            v = l1 * val[a] + l2 * val[b] + l3 * val[c]
            region = img[y_lo : y_hi + 1, x_lo : x_hi + 1]
            region[inside] = np.maximum(region[inside], v[inside])
    return img


def blur(img, r=2):
    """`r` passes of a cross-shaped box blur (wraps at the edges, which are
    empty)."""
    out = img.copy()
    for _ in range(r):
        out = (
            out
            + np.roll(out, 1, 0)
            + np.roll(out, -1, 0)
            + np.roll(out, 1, 1)
            + np.roll(out, -1, 1)
        ) / 5
    return out


def magnitude(delta, src, lo=0.0, hi=1.0):
    """Per body vertex, how far a target moves it, normalized to its maximum
    then remapped so `lo` maps to 0 and `hi` to 1 (clipped)."""
    m = np.linalg.norm(delta[src], axis=1)
    m = m / max(m.max(), 1e-9)
    return np.clip((m - lo) / (hi - lo), 0, 1)


def polyline(points, rect, bins=9):
    """Points (Blender space) -> an x-sorted canvas polyline, binned."""
    pts = np.array([to_canvas(p, rect) for p in points])
    pts = pts[np.argsort(pts[:, 0])]
    edges = np.linspace(pts[0, 0], pts[-1, 0] + 1e-9, bins + 1)
    out = []
    for a, b in zip(edges[:-1], edges[1:]):
        sel = pts[(pts[:, 0] >= a) & (pts[:, 0] < b)]
        if len(sel):
            out.append([round(float(x), 4) for x in sel.mean(0)])
    return out


def face_maps(ob, src):
    """Bakes the makeup masks (R lips, G cheeks) and the landmarks
    the client paints liner, shadow, brows, blush and freckles along. Brows
    follow the upper lid line, so they need no landmark of their own."""
    rect = list(ob["faceRect"])
    lips = magnitude(
        to_blender(
            target("mouth/mouth-upperlip-volume-incr.target")
            + target("mouth/mouth-lowerlip-volume-incr.target"),
            offset=False,
        ),
        src,
        0.12,
        0.55,
    )
    cheeks = magnitude(to_blender(pair("cheek/{s}-cheek-bones-incr.target"), offset=False), src, 0.1, 0.9)
    rgba = np.zeros((MASK_RES, MASK_RES, 4))
    rgba[..., 0] = blur(raster(ob, lips), 1)
    rgba[..., 1] = blur(raster(ob, cheeks), 3)
    rgba[..., 3] = 1
    img = bpy.data.images.new("faceMask", MASK_RES, MASK_RES, alpha=True)
    # Blender images are bottom-up
    img.pixels.foreach_set(rgba[::-1].astype(np.float32).ravel())
    img.filepath_raw = MASK_OUT
    img.file_format = "PNG"
    img.save()
    co = np.array([v.co[:] for v in ob.data.vertices])
    marks = {}
    for eye, side in (("lEye", "l"), ("rEye", "r")):
        up, low = LIDS[eye]
        marks[side + "LidUpper"] = [[round(float(x), 4) for x in to_canvas(p, rect)] for p in up]
        marks[side + "LidLower"] = [[round(float(x), 4) for x in to_canvas(p, rect)] for p in low]
        marks[side + "Eye"] = [round(x, 4) for x in to_canvas(JB[eye], rect)]
        sel = (co[:, 0] > 0) if side == "l" else (co[:, 0] < 0)
        w = cheeks * sel
        marks[side + "Cheek"] = [round(float(x), 4) for x in to_canvas((co * w[:, None]).sum(0) / w.sum(), rect)]
    lip_pts = co[lips > 0.35]
    marks["mouthL"] = [round(x, 4) for x in to_canvas(lip_pts[lip_pts[:, 0].argmax()], rect)]
    marks["mouthR"] = [round(x, 4) for x in to_canvas(lip_pts[lip_pts[:, 0].argmin()], rect)]
    head = weight("head")[src] > 0.98
    tip = np.where(head, co[:, 1], 9).argmin()
    marks["noseTip"] = [round(x, 4) for x in to_canvas(co[tip], rect)]
    return marks


def weights(ob, src):
    """Adds one vertex group per bone and fills it from W (weights under
    0.002 are dropped); `src` maps mesh vertices to base-mesh vertices."""
    for b in BONES:
        ob.vertex_groups.new(name=b)
    for vi, mi in enumerate(src):
        for bi, w in enumerate(W[mi]):
            if w > 0.002:
                ob.vertex_groups[bi].add([vi], float(w), "REPLACE")


def shape_keys(ob, src):
    """Adds a Basis plus one relative key per KB entry (slider -1..1, value 0)."""
    ob.shape_key_add(name="Basis")
    base = np.array([v.co[:] for v in ob.data.vertices])
    for name, d in KB.items():
        k = ob.shape_key_add(name=name, from_mix=False)
        k.slider_min = -1
        k.value = 0
        k.data.foreach_set("co", (base + d[src]).ravel())


def build_eyes(body):
    """Eyeballs (iris painted on a front planar UV) and glossy corneas.
    One mesh, skinned to lEye/rEye, so both eyes are two draw calls."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    for eye in ("lEye", "rEye"):
        c = Vector(JB[eye])
        radius = EYE[eye][1]
        for mat, r, bulge in ((0, radius, 0.0), (1, radius * 1.03, 0.0016)):
            ret = bmesh.ops.create_uvsphere(
                bm, u_segments=28, v_segments=20, radius=r
            )
            vs = ret["verts"]
            # pole to the front (-Y)
            bmesh.ops.rotate(bm, verts=vs, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"))
            for v in vs:
                front = max(0.0, -v.co.y / r)
                if bulge and front > 0.85:
                    v.co.y -= bulge * ((front - 0.85) / 0.15) ** 1.5
                v.co += c
            faces = {f for v in vs for f in v.link_faces}
            for f in faces:
                f.material_index = mat
                f.smooth = True
                for loop in f.loops:
                    p = (loop.vert.co - c) / r
                    loop[uv].uv = (0.5 + p.x * 0.5, 0.5 + p.z * 0.5) if p.y < 0 else (0.02, 0.5)
    me = bpy.data.meshes.new("Eyes")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("Eyes", me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(material("eye"))
    me.materials.append(material("cornea"))
    gl = ob.vertex_groups.new(name="lEye")
    gr = ob.vertex_groups.new(name="rEye")
    for v in me.vertices:
        (gl if v.co.x > 0 else gr).add([v.index], 1.0, "REPLACE")
    # The eyeballs follow the face keys that move the eye sockets, rigidly:
    # each ball takes the shift of the lids around it (the body's own keys).
    ob.shape_key_add(name="Basis")
    skin = np.array([v.co[:] for v in body.data.vertices])
    for name in ("eyeSpacing", "eyeHeight"):
        k = ob.shape_key_add(name=name, from_mix=False)
        k.slider_min = -1
        k.value = 0
        delta = np.array([c.co[:] for c in body.data.shape_keys.key_blocks[name].data]) - skin
        # the lids carry the full shift; the socket skin around them less
        mag = np.linalg.norm(delta, axis=1)
        shift = {}
        for eye in ("lEye", "rEye"):
            near = np.linalg.norm(skin - np.array(JB[eye]), axis=1) < 0.016
            lids = near & (mag > 0.8 * mag[near].max())
            shift[eye == "lEye"] = delta[lids].mean(axis=0)
        k.data.foreach_set(
            "co",
            np.array([v.co[:] + shift[v.co.x > 0] for v in me.vertices]).ravel(),
        )
    return ob


def build_armature():
    """Creates the "Rig" armature: the 52 Mixamo bones on the re-posed body,
    keeping each bone's roll, plus the eye and pony extras under the head."""
    arm = bpy.data.armatures.new("Rig")
    ob = bpy.data.objects.new("Rig", arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    # MakeHuman axes to Blender's (x, -z, y), for turning rest frames
    C = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
    for b in MIX:
        eb = arm.edit_bones.new(b)
        # the A-pose bone with the rig file's roll, then turned by repose()
        # as a whole, so its axes keep the roll's meaning on the lowered arm
        head, tail = (Vector(to_blender(p)[0]) for p in ENDS_A[b])
        eb.head, eb.tail, eb.roll = head, tail, MIX[b]["roll"]
        R = C @ Matrix(TURN[b].tolist()) @ C.transposed()
        m = (R @ eb.matrix.to_3x3()).to_4x4()
        m.translation = Vector(to_blender(ENDS[b][0])[0])
        eb.matrix = m
        eb.length = (Vector(to_blender(ENDS[b][1])[0]) - m.translation).length
    # the extras point straight up (identity rest, as the old rig's bones)
    for b in EXTRA:
        eb = arm.edit_bones.new(b)
        eb.head = Vector(JB[b])
        eb.tail = eb.head + Vector((0, 0, 0.05))
        eb.roll = 0
    for b in BONES:
        if PARENT[b]:
            arm.edit_bones[b].parent = arm.edit_bones[PARENT[b]]
    bpy.ops.object.mode_set(mode="OBJECT")
    return ob


def bind(mesh, rig):
    """Parents a mesh to the rig with an Armature modifier."""
    mesh.parent = rig
    mod = mesh.modifiers.new("Armature", "ARMATURE")
    mod.object = rig


def smooth(ob):
    """Smooth-shades every face."""
    for p in ob.data.polygons:
        p.use_smooth = True


def export(rig, objects, name):
    """One GLB per part, each with the shared rig, so the client loads only
    the hair and clothes a doll wears."""
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    for ob in objects:
        if ob.type == "MESH" and ob.data.shape_keys:
            for key in ob.data.shape_keys.key_blocks:
                key.value = 0
        ob.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT_DIR, name + ".glb"),
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_morph=True,
        # The optimizer strips hair morph normals; the dense barbarian sculpt
        # must avoid allocating them during the raw export as well.
        export_morph_normal=not name.startswith("hair-barbarian-long"),
        export_skins=True,
        export_extras=True,
        export_animations=False,
        export_materials="EXPORT",
        # hair carries root-to-tip shading as vertex colors
        export_vertex_color="ACTIVE",
    )


def piercing_anchors(body):
    """Where piercings sit, in Blender space (Z up), on the base shape: the
    middle of the lower lip, the left nostril, the outer end of the left
    brow, and the navel. Each also carries its outward normal."""
    co = np.array([v.co[:] for v in body.data.vertices])
    nrm = np.array([v.normal[:] for v in body.data.vertices])
    src = BODY_SRC
    lips = np.abs(KB["lips"][src]).sum(1)
    lip_pts = np.where(lips > lips.max() * 0.25)[0]
    centre = lip_pts[np.abs(co[lip_pts, 0]) < 0.006]
    lower = centre[co[centre, 2] < co[lip_pts, 2].mean()]
    lip = lower[co[lower, 1].argmin()]
    nose_d = np.abs(to_blender(target("nose/nose-volume-decr.target"), offset=False)[src]).sum(1)
    nose_pts = np.where(nose_d > nose_d.max() * 0.3)[0]
    # the nostril wing: beside and a little behind and below the tip, on
    # the skin nearest that point
    tip = co[nose_pts[co[nose_pts, 1].argmin()]]
    nostril = np.linalg.norm(co - (tip + np.array([0.014, 0.012, -0.006])), axis=1).argmin()
    upper = LIDS["lEye"][0]
    outer = upper[np.argmax(np.abs(upper[:, 0]))]
    brow_p = outer + np.array([0.004, -0.006, 0.016])
    brow = np.linalg.norm(co - brow_p, axis=1).argmin()
    navel_d = np.abs(to_blender(target("stomach/stomach-navel-in.target"), offset=False)[src]).sum(1)
    navel = navel_d.argmax()

    def at(i):
        return {
            "p": [round(float(x), 4) for x in co[i]],
            "n": [round(float(x), 3) for x in nrm[i]],
        }

    return {"lip": at(lip), "nose": at(nostril), "brow": at(brow), "navel": at(navel)}


def main():
    """Builds and exports everything, honoring the *_ONLY switches in the header."""
    if not JEWELRY_ONLY and not any(os.environ.get(flag) for flag in ("SKIN_ONLY", "BODY_ONLY", "OUTFIT_ONLY")):
        doll_hair.refit_hair.prepare_sources()
    reset()
    rig = build_armature()
    print("Building body", SEX, flush=True)
    body = build_body()
    if os.environ.get("SKIN_ONLY"):
        return
    smooth(body)
    eyes = build_eyes(body)
    bind(body, rig)
    bind(eyes, rig)
    meta = {
        "faceRect": list(body["faceRect"]),
        "eyeRadius": EYE["lEye"][1],
        "marks": MARKS,
        "anchors": piercing_anchors(body),
    }
    ctx = SimpleNamespace(
        P=P, PB=PB, W=W, BONES=BONES, KEYS=KEYS, FACES=FACES, JB=JB,
        HEAD=HEAD, HEADW=weight("head"), GROUPS=GROUPS, weight=weight,
        to_blender=to_blender, new_object=new_object, rig=rig, foot_pose=foot_pose,
        target=target, ENDS=ENDS, GROUND=GROUND, SCALE=SCALE, SUFFIX=SUFFIX,
        lid_line=lid_line, EYE=EYE,
    )
    if JEWELRY_ONLY:
        os.makedirs(OUT_DIR, exist_ok=True)
        # A selected jewelry run needs only the named pieces and the body.
        if not os.environ.get("JEWELRY_PIECES") or LASHES_ONLY:
            for ob in eyelashes.build(ctx):
                bind(ob, rig)
                export(rig, [ob], f"lashes-{ob.name.split('_', 1)[1]}{SUFFIX}")
        if LASHES_ONLY:
            return
        for ob in jewelry.build(ctx, body, BODY_SRC):
            bind(ob, rig)
            export(rig, [ob], f"jewelry-{ob.name.split('_', 1)[1]}{SUFFIX}")
        if os.environ.get("JEWELRY_PIECES"):
            return
        for ob in eyewear.build(ctx):
            bind(ob, rig)
            export(rig, [ob], f"glasses-{ob.name.split('_', 1)[1]}{SUFFIX}")
        for ob in [*accessories.build(ctx), *carried.build(ctx)]:
            bind(ob, rig)
            kind, name = ob.name.split("_", 1)
            export(rig, [ob], f"{kind.lower()}-{name}{SUFFIX}")
        return
    if os.environ.get("BODY_ONLY"):
        # the near body and its eyes alone (not the far body, whose tuck keys
        # need every outfit built): for a quick look at a face-key change
        body["doll"] = json.dumps(meta)
        os.makedirs(OUT_DIR, exist_ok=True)
        export(rig, [body, eyes], f"body{SUFFIX}")
        return
    hair_only = bool(os.environ.get("HAIR_ONLY"))
    # OUTFIT_ONLY=1 rebuilds the body and outfits without the (slow) hair
    outfit_only = bool(os.environ.get("OUTFIT_ONLY"))
    partial_outfit = bool(os.environ.get("OUTFIT_PARTS"))
    detail_only = os.environ.get("DOLL_DETAIL") == "high" and partial_outfit
    print("Building fitted parts", flush=True)
    outfits, poses = ([], {}) if hair_only else doll_outfits.build(ctx, body, BODY_SRC, SEX == "male")
    parts = ([] if outfit_only else doll_hair.build(ctx)) + outfits
    if not hair_only and not partial_outfit:
        parts.extend(fitted_hats.build(ctx))
        parts.extend(eyewear.build(ctx))
        parts.extend(eyelashes.build(ctx))
        parts.extend(accessories.build(ctx))
        parts.extend(carried.build(ctx))
        parts.extend(jewelry.build(ctx, body, BODY_SRC))
    for ob in parts:
        bind(ob, rig)
        # build-time bookkeeping; glTF would ship it as (large) node extras
        for key in ("deleted", "src", "layer_shade"):
            if key in ob:
                del ob[key]
    # on the body, not the rig: optimizers flatten the rig node away
    body["doll"] = json.dumps(meta)
    os.makedirs(OUT_DIR, exist_ok=True)
    if not hair_only and not detail_only:
        export(rig, [body, eyes], f"body{SUFFIX}")
        # far LOD: MakeHuman's CC0 1.6k-vertex proxy, painted with the same face
        proxy = "male1591/male1591" if SEX == "male" else "female1605/female1605"
        proxy_path = f"proxymeshes/{proxy}.proxy"
        lo = proxies.build(ctx, "Lod_body", proxy_path, material("skin"))
        definition = proxies.read_mhclo(os.path.join(proxies.ASSETS, proxy_path)) if poses else None
        heads = np.zeros(len(lo.data.vertices))
        hi = lo.vertex_groups[HEAD].index
        for v in lo.data.vertices:
            for g in v.groups:
                if g.group == hi:
                    heads[v.index] = g.weight
        face_uvs(lo, None, heads)
        # same cover keys, in the same order as the full body's
        for part in parts:
            if part.name.startswith(doll_outfits.WORN) and part.name != "Legwear_sheer-tights" and "fit" not in part:
                pose = proxies.mix(definition, poses[part.name]) if part.name in poses else None
                doll_outfits.tuck(ctx, lo, part, part.name.split("_", 1)[1], pose)
        bind(lo, rig)
        for key in ("deleted", "src"):
            if key in lo:
                del lo[key]
        export(rig, [lo], f"body{SUFFIX}-lo")
    for ob in parts:
        # build-time only, like "deleted": the far body's tucks are made
        if "fit" in ob:
            del ob["fit"]
        if "cover" in ob:
            del ob["cover"]
        if "sheer" in ob:
            del ob["sheer"]
        kind, name = ob.name.split("_", 1)
        # "<name>@lo" is a hand-made far model: hair-<name>-m-lo.glb, which
        # optimize-doll.sh then uses instead of simplifying the near one
        name, lo = name.removesuffix("@lo"), name.endswith("@lo")
        export(rig, [ob], f"{kind.lower()}-{name}{SUFFIX}" + ("-lo" if lo else ""))
    print("wrote", OUT_DIR, "body verts", len(body.data.vertices))
    # the bare rig, for mocap.py to bake clips onto the very same bones
    for ob in list(bpy.data.objects):
        if ob is not rig:
            bpy.data.objects.remove(ob)
    bpy.ops.wm.save_as_mainfile(filepath=RIG_BLEND)


main()
