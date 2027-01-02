"""Hair style registry and builders for the doll: the one place build_doll.py
asks for hair (`build(ctx)`).

It builds the styles made here (MakeHuman proxy and community hair, strand
cards over a scalp cap, sculpted afro, plaits and head wrap, Quaternius
close-crops) and dispatches the rest to hair_built.py, refit_hair.py and
pack_hair.py. Every near model then gets its scalp roots (hair_roots.py) and
root-to-tip shading. HAIR_ONLY=id,id (or "packs") builds just those styles.
Headless Blender only; imported, not run on its own.

Each style is one object named Hair_<id> (ids match HAIR_STYLES in
src/game/avatar/look.ts). Textures become gray strand maps the client tints.
"""

import os

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

import hair_built
import hair_roots
import pack_hair
import proxies
import refit_hair
import strands

# style id -> MakeHuman proxy: the short cuts, where strand cards that short
# read as scraps; MakeHuman's own short-hair meshes hold their shape
PROXY = {
    "crop": "hair/short02/short02.mhclo",
    "swept": "hair/short04/short04.mhclo",
    "textured": "hair/short01/short01.mhclo",
    "fringe": "hair/short03/short03.mhclo",
}
# style id -> MakeHuman community hair (fetch_makehuman.sh), made for the
# MakeHuman base mesh, so it sits on our head with a natural hairline where
# our strand cards read as a skullcap (#312) and the ripped pack had to go (#314)
COMMUNITY = {
    # MargaretToigo, CC0
    "bob": "toigo_blunt_bob_with_bangs",
    "lob": "toigo_curled_under_bob",
    "sidebob": "toigo_inverted_bob",
    # Elvaerwyn, CC0
    "pigtails": "elvs_double_mh_braid",
    "messy-french-braid": "elvs_unkempt_french_braid",
    # RehmanPolanski, CC0
    "messy-bun": "rehmanpolanski_hair_bun_brown",
    # Elvaerwyn, CC-BY
    "waves": "elvs_daisy_hair",
    "long-straight": "elvs_katherine_hair",
    "mid-wavy": "elvs_ashley_may_hair",
    "mid-straight": "elvs_hazel_hair",
    "puffs": "elvs_micky_afro",
    "cornrows": "elvs_braided_rows",
    "quiff": "elvs_maxwell_hair",
    # the ripped pack's styles (#314), and the old strand-card ones (#312)
    # MargaretToigo, Elvaerwyn, littleright and culturalibre, CC0
    "blunt-bob": "toigo_blunt_bob",
    "fishtail": "elvs_french_braid_variation",
    "shag": "littleright_bobcut_hair",
    "crew": "culturalibre_hair_02",
    "tousled": "culturalibre_hair_05",
    # Elvaerwyn, CC-BY
    "sleek-side": "elvs_adrienne_hair",
    "rapunzel": "elvs_island_princess_hair",
    "long-waves": "elvs_that_80s_babe_hair",
    "slick-back": "elvs_grump_hair",
    "top-knot": "elvs_braid_bun",
    # culturalibre after miccall, CC-BY
    "layered-long": "culturalibre_hair_17",
    "side-fringe": "culturalibre_hair_18",
    # culturalibre after ucupumar's BlendSwap model, CC-BY
    "spiky-pony": "culturalibre_hair_13",
    # the 2026 cuts (hair_roots.py grows them from the scalp), pinned one by
    # one in src/hair-community.json. brkurt, Faydaen, Umongus, Cortu and
    # culturalibre, CC0
    "italian-bob": "frenchbob",
    "claw-clip": "hair1",
    "bixie": "hair_06",
    "messy-top-bun": "Messy_Bun",
    "messy-fringe": "short_messy",
    "ivy-league": "mhair02",
    # culturalibre, Elvaerwyn and WojackOWL, CC-BY
    "french-bob": "hair_08",
    "butterfly": "hair_07",
    "short-curls": "hair_09",
    "collarbone-lob": "elvs_short_daisyh1",
    "half-up-pony": "elvs_keylth_hair_m1",
    "slick-pony": "AfroPonytail",
    "two-braids": "Two_Braided_Cornrows_Female",
    "short-locs": "Dreads_with_Fade",
    "curtains": "Short_Hair_B",
}
PROXY |= {style: f"hair/{name}/{name}.mhclo" for style, name in COMMUNITY.items()}
# community ponytails whose tails sway on the pony bone (swing): where the
# tail leaves the head, from the head joint (x, y back, z up), as
# refit_hair.py's `swing`; it also gives the tie its hair-anchors.json ring
SWING = {"slick-pony": (0.0, 0.05, 0.0), "half-up-pony": (0.0, 0.05, 0.07)}
# community styles whose front locks hang across the eyes: clear_eyes sweeps
# them round past the outer eye corners, as if tucked back (#1102); the
# rest keep their bangs. The value: how far above the eyes' middle the sweep
# starts, under the blunt fringe long-straight keeps, at the hairline for
# mid-wavy's center-parted curtain
CLEAR_EYES = {"long-straight": 0.035, "mid-wavy": 0.06}


def diffuse(path):
    """The diffuse texture a proxy's .mhmat names, beside its .mhclo (or,
    when it names none, the one image in the folder)."""
    folder = os.path.dirname(path)
    with open(os.path.join(proxies.ASSETS, path)) as f:
        mhmat = next(line.split()[1] for line in f if line.startswith("material "))
    with open(os.path.join(proxies.ASSETS, folder, mhmat)) as f:
        # (some name it by an absolute path on the author's machine)
        named = [os.path.basename(line.split()[1].replace("\\", "/")) for line in f if line.startswith("diffuseTexture ")]
    here = os.path.join(proxies.ASSETS, folder)
    if not named or not os.path.isfile(os.path.join(here, named[0])):
        named = [n for n in sorted(os.listdir(here)) if n.lower().endswith(".png")][:1]
    return os.path.join(folder, named[0])


def swing(ctx, ob, start):
    """Moves weight onto the pony bone for strands hanging behind and below
    `start` (Blender space), so tails sway: a share t of the vertex's whole
    weight, every other bone's (the head's, and the neck's a fitted proxy
    can carry) scaled down to make room, so the tail rides the pony bone
    fully, not only its head share."""
    pony = ob.vertex_groups["pony"]
    for v in ob.data.vertices:
        behind = v.co.y - start[1]
        below = start[2] - v.co.z
        t = float(np.clip(min(behind / 0.05, 1) * np.clip(below / 0.08 + 0.5, 0, 1), 0, 1))
        if t > 0:
            had = 0.0
            for g in v.groups:
                if g.group == pony.index:
                    had = g.weight
                else:
                    g.weight *= 1 - t
            pony.add([v.index], t + (1 - t) * had, "REPLACE")


def hairline(ctx, x, y):
    """Height of a natural hairline around the head: high over the forehead,
    low at the nape, eased between, so cut edges follow one smooth curve."""
    head = ctx.JB["head"]
    eye_z = ctx.JB["lEye"][2]
    # 0 at the back of the head (+y), 1 at the front
    f = (1 - np.cos(np.arctan2(x - head[0], y - head[1]))) / 2
    return eye_z - 0.035 + 0.085 * f**1.5


def scalp_hair(ctx, name, mat, extra, rise=0.0):
    """A slicked scalp shell (head skin above the brow line and behind the
    hairline, pushed out a few millimeters) plus whatever `extra(bm, ctx)`
    adds to the bmesh. Added verts ride the nearest scalp vertex. `rise`
    lifts the hairline, for a cap whose edge hides under strand roots."""
    faces = []
    for f in ctx.FACES["body"]:
        pts = ctx.PB[f]
        if ctx.HEADW[f].min() < 0.98:
            continue
        # any face reaching above the hairline; its low corners clamp to it
        if (pts[:, 2] > hairline(ctx, pts[:, 0], pts[:, 1]) + rise).any():
            faces.append(f)
    used = sorted({i for f in faces for i in f})
    remap = {o: n for n, o in enumerate(used)}
    verts = ctx.to_blender(ctx.P[used])
    verts[:, 2] = np.maximum(verts[:, 2], hairline(ctx, verts[:, 0], verts[:, 1]) + rise)
    ob = ctx.new_object(name, verts, [[remap[i] for i in f] for f in faces])
    ob.data.update()
    nrm = np.array([v.normal[:] for v in ob.data.vertices])
    ob.data.vertices.foreach_set("co", (verts + nrm * 0.004).ravel())
    ob.data.materials.append(mat)
    src = np.array(used)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    extra(bm, ctx)
    bm.to_mesh(ob.data)
    bm.free()
    for p in ob.data.polygons:
        p.use_smooth = True
    co = np.array([v.co[:] for v in ob.data.vertices])
    base = co[: len(used)]
    tree = KDTree(len(base))
    for i, p in enumerate(base):
        tree.insert(p, i)
    tree.balance()
    near = np.array([tree.find(p)[1] for p in co[len(used) :]], int)
    full_src = np.concatenate([src, src[near]]) if len(near) else src
    proxies.attach(
        ctx,
        ob,
        ctx.W[full_src],
        {k: d[full_src] for k, d in ctx.KEYS.items()},
    )
    return ob


# Quaternius CC0 Universal Base Characters pack, unzipped by hand (README step 2);
# when absent, the close-crop styles are republished from the shipped GLBs.
UBC = "/tmp/ubc/Universal Base Characters[Standard]/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/"


def _ubc_mesh(ctx, gltf):
    """Vertices (world space) and faces of a pack hairstyle's mesh."""
    ctx.existing = {o.name for o in bpy.context.scene.objects}
    bpy.ops.import_scene.gltf(filepath=UBC + gltf)
    src = next(o for o in bpy.context.scene.objects if o.type == "MESH" and o.name.startswith("Hair_"))
    co = np.array([(src.matrix_world @ v.co)[:] for v in src.data.vertices])
    faces = [list(p.vertices) for p in src.data.polygons]
    # the pack's helper empties and icosphere come along: drop them all
    for o in list(bpy.context.scene.objects):
        if o.name not in ctx.existing:
            bpy.data.objects.remove(o)
    return co, faces


def ubc_hair(ctx, name, gltf, mat, grow=0.012, keep=None, lift=None):
    """A Quaternius (CC0) hairstyle refitted to our head: the pack's buzz cut
    (the same sex's) is mapped onto the head's bounding box (brow up, grown a
    little) and every style takes that same map, so a taller cut keeps its
    height. Each vertex then rides its nearest head-skin vertex for bones and
    shape keys."""
    female = os.environ.get("DOLL_SEX", "female") == "female"
    ref, _ = _ubc_mesh(ctx, "Hair_BuzzedFemale.gltf" if female else "Hair_Buzzed.gltf")
    co, faces = _ubc_mesh(ctx, gltf)
    hlo, hhi = ref.min(axis=0), ref.max(axis=0)
    head = np.array([i for f in ctx.FACES["body"] for i in f if ctx.HEADW[i] > 0.98])
    head = np.unique(head)
    pts = ctx.PB[head]
    pts = pts[pts[:, 2] > ctx.JB["lEye"][2] - 0.02]
    lo, hi = pts.min(axis=0) - grow, pts.max(axis=0) + grow
    co = lo + (co - hlo) / (hhi - hlo) * (hi - lo)
    if lift is not None:
        # `lift(z, top)` pushes each vertex out from the head's center by that
        # many meters: volume on top, tight at the sides
        c = (lo + hi) / 2
        d = co - c
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        co = co + d * np.array([lift(p[2], hi[2]) for p in co])[:, None]
    if keep is not None:
        # `keep(centroid, top)` drops faces, e.g. the sides, for shaved cuts
        faces = [f for f in faces if keep(co[f].mean(axis=0), hi[2])]
        used = sorted({i for f in faces for i in f})
        remap = {o: n for n, o in enumerate(used)}
        co = co[used]
        faces = [[remap[i] for i in f] for f in faces]
    ob = ctx.new_object(name, co, faces)
    ob.data.materials.append(mat)
    for p in ob.data.polygons:
        p.use_smooth = True
    skin = np.unique(np.array([i for f in ctx.FACES["body"] for i in f if ctx.HEADW[i] > 0.5]))
    tree = KDTree(len(skin))
    for i, p in enumerate(ctx.PB[skin]):
        tree.insert(p, i)
    tree.balance()
    near = skin[[tree.find(p)[1] for p in co]]
    proxies.attach(ctx, ob, ctx.W[near], {k: d[near] for k, d in ctx.KEYS.items()})
    return ob


def _top(bm):
    """Height of the highest vertex in the bmesh (the crown of the scalp shell)."""
    return max(v.co.z for v in bm.verts)


def afro(ctx, mat):
    """An afro puff: one rounded cloud with fine curl texture, cut back from
    the face and the nape so the hairline frames the face."""
    head = ctx.JB["head"]

    def extra(bm, ctx):
        top = _top(bm)
        centre = Vector((head[0], head[1] + 0.02, top - 0.035))
        ret = bmesh.ops.create_uvsphere(bm, u_segments=56, v_segments=36, radius=1)
        for v in ret["verts"]:
            d = v.co.copy()
            # fine curls: many small bumps over the surface
            bump = 1 + 0.05 * np.sin(d.x * 53 + d.z * 17) * np.sin(d.y * 47 + d.z * 31)
            p = Vector((d.x * 0.145, d.y * 0.15, d.z * 0.12)) * bump + centre
            line = hairline(ctx, p.x, p.y) + 0.012
            if p.z < line:
                # fold the underside in onto the hairline so the puff closes
                # on the head instead of leaving an open rim
                k = 0.098 / max(1e-6, Vector((p.x - head[0], p.y - head[1], 0)).length)
                p = Vector((head[0] + (p.x - head[0]) * min(1, k), head[1] + (p.y - head[1]) * min(1, k), line))
            v.co = p

    return scalp_hair(ctx, "Hair_afro", mat, extra)


def plaits(
    ctx,
    mat,
    name,
    count=48,
    length=0.5,
    radius=0.0075,
    pulse=0.35,
    cycles=16,
    rows=2,
    jitter=0.0,
    sides=5,
    seed=1,
    steps=26,
):
    """Hanging tubes from rows round the back and sides of the hairline, falling
    behind the shoulders. `pulse` and `cycles` make the tube's radius swell
    like a weave; `jitter` varies each tube's length and thickness (locs)."""
    head = ctx.JB["head"]
    eye_z = ctx.JB["lEye"][2]
    shoulder_z = ctx.JB["lArm"][2]
    rng = np.random.default_rng(seed)
    row_z = [0.085, 0.035, -0.015, -0.06][:rows]

    def extra(bm, ctx):
        scalp = [v.co.copy() for v in bm.verts]
        per_row = count // rows
        for k in range(count):
            row = k % rows
            a = np.radians(-150 + 300 * (k // rows) / (per_row - 1))
            # angle 0 is the back of the head (+y), +-150 the temples
            d = np.array([np.sin(a), np.cos(a)])
            z = eye_z + row_z[row]
            probe = Vector((head[0] + d[0] * 0.2, head[1] + d[1] * 0.2, z))
            start = min(scalp, key=lambda c: (c - probe).length)
            reach = length * (1 + jitter * (rng.random() - 0.5) * 1.2)
            thick = radius * (1 + jitter * (rng.random() - 0.3))
            phase = rng.random() * 6.28
            prev = None
            for i in range(steps):
                t = i / (steps - 1)
                zz = start.z - t * reach
                # out from the scalp, then behind the shoulders below the neck
                out = 0.012 + (0.05 * min(1, (start.z - zz) / 0.12))
                xy = np.array([start.x, start.y]) + np.append(d, 0)[:2] * out
                if zz < shoulder_z + 0.05:
                    xy[1] = max(xy[1], head[1] + 0.07 + 0.05 * (shoulder_z + 0.05 - zz))
                    xy[0] *= 0.85
                r = thick * (1 + pulse * abs(np.sin(t * np.pi * cycles + phase))) * min(1.0, 0.55 + t * 6)
                c = Vector((xy[0], xy[1], zz))
                ring = []
                for j in range(sides):
                    th = 2 * np.pi * j / sides
                    ring.append(bm.verts.new(c + Vector((np.cos(th) * r, np.sin(th) * r, 0))))
                if prev:
                    for j in range(sides):
                        bm.faces.new((prev[j], prev[(j + 1) % sides], ring[(j + 1) % sides], ring[j]))
                prev = ring
            # a rounded tip, so no tube is left open
            bm.faces.new(prev)

    return scalp_hair(ctx, name, mat, extra)


def braids(ctx, mat, count=48, length=0.5):
    """Knotless braids: plaits from two rows round the back and sides."""
    return plaits(ctx, mat, "Hair_braids", count=count, length=length)


def box_braids(ctx, mat):
    """Box braids: thicker, longer plaits in three rows, a heavier weave."""
    return plaits(
        ctx, mat, "Hair_box-braids", count=100, length=0.66, radius=0.0058, pulse=0.55, cycles=26, rows=4, seed=3
    )


def box_braids_lo(ctx, mat):
    """Hand-made far twin for box braids within the street far-hair budget."""
    return plaits(
        ctx,
        mat,
        "Hair_box-braids@lo",
        count=48,
        length=0.66,
        radius=0.0105,
        pulse=0.35,
        cycles=8,
        rows=4,
        sides=4,
        steps=6,
        seed=3,
    )


def locs(ctx, mat):
    """Locs: thick ropes of uneven length and thickness, a soft irregular
    swell rather than a weave."""
    return plaits(
        ctx,
        mat,
        "Hair_locs",
        count=120,
        length=0.42,
        radius=0.0062,
        pulse=0.12,
        cycles=4,
        rows=4,
        jitter=0.9,
        sides=6,
        seed=5,
    )


def locs_lo(ctx, mat):
    """Hand-made far twin for locs within the street far-hair budget."""
    return plaits(
        ctx,
        mat,
        "Hair_locs@lo",
        count=48,
        length=0.42,
        radius=0.010,
        pulse=0.12,
        cycles=4,
        rows=4,
        jitter=0.9,
        sides=4,
        steps=6,
        seed=5,
    )


def _surface(bm, zs, n, point, skip=None):
    """Grid surface of rings over heights `zs` with `n` samples round each:
    `point(z, a)` gives a vertex for the angle a (0 = the back, pi = the
    front); `skip(z, a)` returns None, or the angle of the opening's rim when
    the vertex falls inside the opening, which cuts the faces inside it. Rings wrap, so the surface is a closed sleeve."""
    grid = []
    cut = []
    for z in zs:
        row, gone = [], []
        for j in range(n):
            a = 2 * np.pi * j / n
            edge = skip(z, a) if skip else None
            # a vertex inside the opening slides sideways onto its rim, so
            # the cut edge is smooth instead of stepping ring by ring
            row.append(bm.verts.new(point(z, edge if edge is not None else a)))
            gone.append(edge is not None)
        grid.append(row)
        cut.append(gone)
    for r in range(len(zs) - 1):
        for j in range(n):
            k = (j + 1) % n
            if cut[r][j] and cut[r][k] and cut[r + 1][k] and cut[r + 1][j]:
                continue
            bm.faces.new((grid[r][j], grid[r][k], grid[r + 1][k], grid[r + 1][j]))


def _head_box(bm, ctx):
    """Center and half-extents (x, y) of the scalp shell, and its top."""
    eye_z = ctx.JB["lEye"][2]
    pts = [v.co for v in bm.verts if v.co.z > eye_z]
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    return (
        (max(xs) + min(xs)) / 2,
        (max(ys) + min(ys)) / 2,
        (max(xs) - min(xs)) / 2,
        (max(ys) - min(ys)) / 2,
        max(p.z for p in pts),
    )


def _cloth_dome(ctx, bm, top, rise, grow, fold_fn, n, rows):
    """A dome of cloth from the brow round the skull, lower at the back where
    the hairline is, closing at the crown `rise` above the scalp. `grow` is how
    far it stands off the head; `fold_fn(t, a)` adds the cloth's ridges."""
    cx, cy, rx, ry, _ = _head_box(bm, ctx)
    eye_z = ctx.JB["lEye"][2]
    crown = top + rise

    def base(a):
        # the front edge sits at the brow, the back reaches the nape
        return eye_z + 0.012 - 0.05 * (1 + np.cos(a)) / 2

    zs = list(np.linspace(crown, eye_z - 0.04, rows))

    def point(z, a):
        z = max(z, base(a))
        t = np.clip((z - base(a)) / (crown - base(a)), 0, 1)
        k = np.sqrt(max(0.0, 1 - t**2))
        # a head narrows toward the nape
        taper = 1 - 2.2 * max(0.0, eye_z - z)
        w = ((rx + grow + fold_fn(t, a)) * k + 0.003) * taper
        d = ((ry + grow + fold_fn(t, a)) * k + 0.003) * taper
        return Vector((cx + np.sin(a) * w, cy + np.cos(a) * d, z))

    _surface(bm, zs, n, point)
    return cx, cy, rx, ry


def head_wrap(ctx, mat):
    """A head wrap: a snug dome of cloth, two wound bands and a knot at the
    front, the way a scarf is tied."""

    def extra(bm, ctx):
        top = _head_box(bm, ctx)[4]

        def fold(t, a):
            # the cloth swells where it is wound over itself
            return 0.005 * (np.exp(-(((t - 0.18) / 0.07) ** 2)) + np.exp(-(((t - 0.5) / 0.07) ** 2)))

        cx, cy, rx, ry = _cloth_dome(ctx, bm, top, 0.012, 0.012, fold, 72, 44)
        # the knot: two flat lobes and a squashed center twist, tied at the
        # front of the crown
        at = Vector((cx, cy - ry * 0.7, top - 0.022))
        for side in (1, -1):
            ret = bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=1)
            for v in ret["verts"]:
                d = v.co.copy()
                v.co = Vector((d.x * 0.042, d.y * 0.02, d.z * 0.024))
                v.co.rotate(Euler((0, side * 0.55, 0)))
                v.co += at + Vector((side * 0.05, -0.008, 0.006))
        ret = bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1)
        for v in ret["verts"]:
            v.co = Vector((v.co.x * 0.016, v.co.y * 0.014, v.co.z * 0.02)) + at + Vector((0, -0.012, 0.004))

    return scalp_hair(ctx, "Hair_head-wrap", mat, extra)


def shade_strands(ctx, ob):
    """Root-to-tip shading as vertex colors: hair near the scalp sits in its
    own shadow and reads darker and denser; lengths and tips catch the light.
    The client multiplies these into the hair color."""
    scalp = ctx.PB[[i for f in ctx.FACES["body"] for i in f if ctx.HEADW[i] > 0.98]]
    tree = KDTree(len(scalp))
    for i, p in enumerate(scalp):
        tree.insert(p, i)
    tree.balance()
    me = ob.data
    attr = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    me.color_attributes.active_color = attr
    eye_z = ctx.JB["lEye"][2]
    layer = list(ob["layer_shade"]) if "layer_shade" in ob else None
    for v in me.vertices:
        d = tree.find(v.co)[2]
        root = np.clip(d / 0.035, 0, 1)  # 0 on the scalp, 1 a few cm out
        below = np.clip((eye_z - v.co.z) / 0.25, 0, 1)  # lengths past the face
        t = np.clip(root * 0.7 + below * 0.5, 0, 1)
        g = 0.5 + 0.5 * t**0.8
        if layer is not None and v.index < len(layer):
            g *= layer[v.index]
        attr.data[v.index].color = (g, g, g, 1.0)


def strand_style(ctx, name, strand_mat, **style):
    """Strand cards; the root cap hair_roots.py joins under every style
    covers the scalp between them (it replaced a combed cap whose hairline
    stood 8 mm up the forehead, a swim cap's rim)."""
    return strands.build(ctx, name, strand_mat, **style)


def proxy_source_material(style, path):
    """Load the MakeHuman material's original images without painting or resizing them."""
    folder = os.path.dirname(os.path.join(proxies.ASSETS, path))
    with open(os.path.join(proxies.ASSETS, path)) as f:
        mhmat = next(line.split()[1] for line in f if line.startswith("material "))
    with open(os.path.join(folder, mhmat)) as f:
        settings = dict(line.strip().split(maxsplit=1) for line in f if len(line.strip().split(maxsplit=1)) == 2)

    image = bpy.data.images.load(os.path.join(proxies.ASSETS, diffuse(path)), check_existing=True)
    image.pack()
    pixels = refit_hair._pixels(image, None)
    alpha = bool((pixels[..., 3] < 0.99).any())
    mat = proxies.textured(f"hair_original_{style}", image, alpha=alpha)
    refit_hair.set_source_luminance(mat, pixels)
    mat["hair_source_coverage"] = bool(alpha)
    tree = mat.node_tree
    bsdf = tree.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 1.0 - 0.75 * float(settings.get("shininess", 0.5))

    def texture(role):
        filename = os.path.basename(settings.get(role + "Texture", "").replace("\\", "/"))
        filename = os.path.join(folder, filename)
        if not os.path.isfile(filename):
            if role + "Texture" in settings:
                print(f"hair {style}: missing source {role} map {filename}")
            return None
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images.load(filename, check_existing=True)
        node.image.colorspace_settings.name = "Non-Color"
        node.image.pack()
        return node

    normal = texture("normalmap")
    if normal:
        node = tree.nodes.new("ShaderNodeNormalMap")
        node.inputs["Strength"].default_value = float(settings.get("normalmapIntensity", 1.0))
        tree.links.new(normal.outputs["Color"], node.inputs["Color"])
        tree.links.new(node.outputs["Normal"], bsdf.inputs["Normal"])
    occlusion = texture("aomap")
    if occlusion:
        group = bpy.data.node_groups.get("glTF Material Output")
        if group is None:
            group = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
            group.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
        node = tree.nodes.new("ShaderNodeGroup")
        node.node_tree = group
        tree.links.new(occlusion.outputs["Color"], node.inputs["Occlusion"])
    specular = texture("specularmap")
    if specular:
        tree.links.new(specular.outputs["Color"], bsdf.inputs["Specular IOR Level"])
    return mat


def proxy_hair(ctx, style):
    """Fit the full proxy, with its authored images and UV coordinates."""
    path = PROXY.get(style, f"hair/{style}/{style}.mhclo")
    mat = proxy_source_material(style, path)
    ob = proxies.build(ctx, f"Hair_{style}", path, mat)
    if style in SWING:
        swing(ctx, ob, ctx.JB["head"] + np.array(SWING[style]))
    if style in CLEAR_EYES:
        clear_eyes(ctx, ob, CLEAR_EYES[style])
    return ob


def clear_eyes(ctx, ob, top, clear=np.radians(44), reach=np.radians(115)):
    """Sweeps the locks that hang across the eyes round the head to past the
    outer eye corners, as if tucked back. Each lock (a mesh island) turns
    about the head's vertical axis toward its own side, no further off the
    skin than it was (so a fringe that stood off the brow doesn't flare out
    at the temple): angles from straight ahead up to `reach` squeeze into
    `clear` .. `reach`. The sweep eases in from `top` (meters over the eyes'
    middle) down to their upper edge and back out below the chin, so the
    part, the hairline and the lengths over the chest stay where the model
    put them, and nothing is cut or thinned: the locks only bend.
    test_clear_eyes.py checks the shipped models."""
    me = ob.data
    n = len(me.vertices)
    co = np.empty(n * 3)
    me.vertices.foreach_get("co", co)
    co = co.reshape(n, 3)
    # each lock's side: the sign of its mean x (the islands, by union-find)
    parent = np.arange(n)

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for e in me.edges:
        a, b = root(e.vertices[0]), root(e.vertices[1])
        if a != b:
            parent[a] = b
    lock = np.array([root(i) for i in range(n)])
    sums = np.bincount(lock, weights=co[:, 0], minlength=n)
    side = np.where(sums[lock] < 0, -1.0, 1.0)
    head = ctx.JB["head"]
    eye_z = ctx.JB["lEye"][2]
    x, y = co[:, 0] - head[0], co[:, 1] - head[1]
    r = np.hypot(x, y)
    # angle from straight ahead (-y), toward the lock's own side
    a = np.arctan2(x, -y) * side
    z = co[:, 2]
    # all of it from the top of the eyes (16 mm over their middle) to the
    # lower lids, easing back to the model by the shoulders
    w = hair_roots._smooth((eye_z + top - z) / (top - 0.016)) * (1 - hair_roots._smooth((eye_z - 0.03 - z) / 0.13))
    # the turn: `clear` straight ahead, none from `reach` round, so the angles
    # ahead squeeze into clear .. reach; a tip that strays past the middle
    # turns with its lock, and a lock wrapping round the back stays whole
    a2 = (a + w * clear * np.clip(1 - np.abs(a) / reach, 0, None)) * side
    moved = co.copy()
    moved[:, 0] = head[0] + r * np.sin(a2)
    moved[:, 1] = head[1] - r * np.cos(a2)
    # back to the height over the skin the vertex had (never into it): the
    # nearest skin, so it eases over an ear where a ray's hit would jump
    bvh = BVHTree.FromPolygons([tuple(p) for p in ctx.PB], [tuple(f) for f in ctx.FACES["body"]])

    def over(p):
        loc, normal, _, dist = bvh.find_nearest(Vector(p))
        out = (Vector(p) - loc) / max(dist, 1e-9)
        return loc, (out if out.dot(normal) >= 0 else -out), dist * (1 if out.dot(normal) >= 0 else -1)

    for i in np.flatnonzero(np.abs(moved - co).max(axis=1) > 1e-5):
        gap = over(co[i])[2]
        loc, out, now = over(moved[i])
        moved[i] = loc + out * max(min(now, gap), 0.003)
    flat = (moved - co).ravel()
    # the shape keys hold whole positions: move them with the basis
    if me.shape_keys:
        for kb in me.shape_keys.key_blocks:
            cur = np.empty(n * 3)
            kb.data.foreach_get("co", cur)
            kb.data.foreach_set("co", cur + flat)
    me.vertices.foreach_set("co", moved.ravel())
    me.update()
    print(f"clear_eyes {ob.name}: {int((np.abs(flat.reshape(n, 3)).max(1) > 0.001).sum())} vertices moved", flush=True)


def _ubc_buzz(ctx, solid):
    """buzz: the Quaternius buzzed shell, the same sex's."""
    female = os.environ.get("DOLL_SEX", "female") == "female"
    return ubc_hair(ctx, "Hair_buzz", "Hair_BuzzedFemale.gltf" if female else "Hair_Buzzed.gltf", solid)


def _top_volume(z, t):
    """Lift (m) of a cut's crown over the head: 0 below 7.5 cm under the top
    `t`, easing (smoothstep) to 1.8 cm at 2.5 cm under it."""
    k = np.clip((z - (t - 0.075)) / 0.05, 0, 1)
    return 0.018 * k * k * (3 - 2 * k)


def _tapered(volume):
    """The fade: the cut hugs the scalp at its hem (roots read dark, so it
    shades into skin) and swells only toward the crown."""

    def lift(z, t):
        k = np.clip((z - (t - 0.14)) / 0.06, 0, 1)
        return volume(z, t) - 0.011 * (1 - k * k * (3 - 2 * k))

    return lift


def _shaved_sides(ctx, solid):
    """shaved sides: the parted cut, lifted into volume on top and left
    tight at the sides and back; above the ears the sides are clipped away:
    bare skin, then the fade."""

    def undercut(c, t):
        return c[2] > t - 0.1 or abs(c[0]) < 0.045

    return ubc_hair(
        ctx, "Hair_shaved-sides", "Hair_SimpleParted.gltf", solid, lift=_tapered(_top_volume), keep=undercut
    )


def _edges(ctx, solid):
    """edges: the sleek parted cut, hugging the scalp and faded at the nape."""
    ob = ubc_hair(ctx, "Hair_sleek", "Hair_SimpleParted.gltf", solid, grow=0.016, lift=_tapered(lambda z, t: 0.0))
    ob.name = "Hair_edges"
    return ob


# strand-card styles: length (m), wave (slow S), curl (tight spirals),
# volume (lift off the scalp); ids match HAIR_STYLES in src/game/avatar/look.ts
STRAND_STYLES = {
    "long-curly": dict(length=0.5, count=492, curl=0.022, volume=1.8),
    # a defined twist-out: loose spirals with lift, to the shoulder
    "twist-out": dict(length=0.3, count=480, curl=0.03, wave=0.02, volume=2.2),
}


# The shipped (optimized) models, the source of last resort in republished().
PUBLISHED = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "public", "models", "doll")


def republished(ctx, style):
    """A style rebuilt from its own published model, for the pack styles
    whose source pack is no longer on disk (pack_hair.py; the pack is the
    ripped one #314 replaces): the near model's mesh, bone weights, shape
    keys and atlas as they shipped, unbound from the file's rig so the
    build binds it to the doll's again (and hair_roots.py grows it from the
    scalp). Keys the shipped file had pruned as zero come back as zero."""
    sfx = "-m" if os.environ.get("DOLL_SEX", "female") == "male" else ""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(PUBLISHED, f"hair-{style}{sfx}.glb"))
    added = [o for o in bpy.data.objects if o not in before]
    ob = next(o for o in added if o.type == "MESH")
    world = ob.matrix_world.copy()
    for mod in list(ob.modifiers):
        ob.modifiers.remove(mod)
    ob.parent = None
    ob.matrix_world = world
    # the file's rig rests at the origin unturned: its world space is the
    # build's, so the transform can go into the vertices (keys and all)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in added:
        if o is not ob:
            bpy.data.objects.remove(o)
    # shade_strands paints the root-to-tip shading afresh
    for attr in list(ob.data.color_attributes):
        ob.data.color_attributes.remove(attr)
    ob.name = ob.data.name = f"Hair_{style}"
    return ob


def builders():
    """Style id -> a function of (ctx, materials) building its parts: every
    style this module makes except the pack ones (pack_hair.py). One table,
    so the full build and HAIR_ONLY build the same things."""
    make = {style: (lambda ctx, m, style=style: [proxy_hair(ctx, style)]) for style in PROXY}
    make |= {
        "afro": lambda ctx, m: [afro(ctx, m["solid"])],
        "braids": lambda ctx, m: [braids(ctx, m["solid"])],
        "box-braids": lambda ctx, m: [box_braids(ctx, m["solid"]), box_braids_lo(ctx, m["solid"])],
        "locs": lambda ctx, m: [locs(ctx, m["solid"]), locs_lo(ctx, m["solid"])],
        "head-wrap": lambda ctx, m: [head_wrap(ctx, m["solid"])],
    }
    make |= {
        n: (lambda ctx, m, n=n: [refit_hair.build_style(ctx, n, refit_hair.STYLES[n])]) for n in refit_hair.STYLES
    }
    # the styles built in hair_built.py (#396) make their own materials: the
    # near model and its hand-made far one
    make |= {n: (lambda ctx, m, n=n: hair_built.style(ctx, n)) for n in hair_built.STYLE_IDS}
    make |= {
        n: (lambda ctx, m, n=n, st=st: [strand_style(ctx, f"Hair_{n}", m["strand"], seed=len(n), **st)])
        for n, st in STRAND_STYLES.items()
    }

    def ponytail(ctx, m):
        # a high ponytail: slicked back to a band at the crown's back, the
        # tail on the pony bone so it swings
        pony = strand_style(ctx, "Hair_ponytail", m["strand"], seed=9, length=0.42, count=420, wave=0.004, tie=(0.085, 0.045))
        swing(ctx, pony, ctx.JB["head"] + np.array([0, 0.08, 0.05]))
        return [pony]

    make["ponytail"] = ponytail
    # close-cropped styles. bald has no model (the client wears none). From
    # the Quaternius pack when it is unzipped at UBC, else as shipped (the
    # pack's current download no longer holds the shells these were cut from)
    ubc = {"buzz": _ubc_buzz, "shaved-sides": _shaved_sides, "edges": _edges}
    for n, fn in ubc.items():
        if os.path.isdir(UBC):
            make[n] = lambda ctx, m, fn=fn: [fn(ctx, m["solid"])]
        else:
            make[n] = lambda ctx, m, n=n: [republished(ctx, n)]
    # the pack styles: from the pack when it is on disk, else as shipped
    for n in pack_hair.STYLES:
        if os.path.isdir(pack_hair.PACK_DIR):
            make[n] = lambda ctx, m, n=n: pack_hair.build(ctx, [n])
        else:
            make[n] = lambda ctx, m, n=n: [republished(ctx, n)]
    return make


def _hair_copy_without_morphs(ob):
    """Copy the fitted mesh, keeping the authored materials and bone weights."""
    twin = ob.copy()
    twin.data = ob.data.copy()
    bpy.context.collection.objects.link(twin)
    twin.shape_key_clear()
    return twin


def _decimate_hair(ob, ratio):
    """Simplify a distance mesh without touching its full-detail source."""
    bpy.context.view_layer.objects.active = ob
    modifier = ob.modifiers.new("Distant strand cards", "DECIMATE")
    modifier.ratio = ratio
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def _decimated_hair_copy(ob, ratio):
    """Copy a fitted hairstyle and simplify its distance mesh without morphs."""
    twin = _hair_copy_without_morphs(ob)
    _decimate_hair(twin, ratio)
    return twin


def _pigtail_distance_twin(ctx, ob, scalp):
    """Keep root coverage under the distant copy's simplified strand cards."""
    # Leave room in the crowd budget for the 680-triangle cap.
    twin = _decimated_hair_copy(ob, 0.1)
    sid = "braided-pigtails"
    roots = hair_roots.cap(ctx, scalp, sid, {"tone": hair_roots.tone(twin), "part": "center"})
    joined = hair_built._join(twin, roots)
    joined.name = joined.data.name = f"Hair_{sid}@lo"
    return joined


def _taper_distance_twin(ctx, ob):
    """Keep the original taper's opaque nape clear of the head at distance."""
    twin = _decimated_hair_copy(ob, 0.12)
    # Decimated triangles can span the curve of the head and cross the skin
    # even when all of their corners clear it. Probe the simplified surfaces.
    refit_hair.lift_cap(ctx, twin, clearance=0.002, index=0)
    twin.name = twin.data.name = "Hair_curly-taper@lo"
    return twin


def _spiral_layer(ob, cap):
    """Copy one layer of a textured curl source for its distant mesh."""
    twin = _hair_copy_without_morphs(ob)
    mesh = bmesh.new()
    mesh.from_mesh(twin.data)
    slots = [material.name.endswith("_cap") for material in twin.data.materials]
    discard = [face for face in mesh.faces if slots[face.material_index] != cap]
    bmesh.ops.delete(mesh, geom=discard, context="FACES")
    mesh.to_mesh(twin.data)
    mesh.free()
    return twin


def _spiral_distance_twin(ob, sid="spiral-curls", ratio=0.02):
    """Keep the authored scalp and simplify only the detached curls."""
    cap = _spiral_layer(ob, cap=True)
    strands = _spiral_layer(ob, cap=False)
    # 2% of the 76,000 strand triangles leaves room for the full scalp layer.
    _decimate_hair(strands, ratio)
    twin = hair_built._join(strands, cap)
    twin.name = twin.data.name = f"Hair_{sid}@lo"
    return twin


def _polybit_distance_twin(ctx, ob, scalp, sid):
    """Add a scalp underlay only to the independently simplified crowd mesh."""
    tris = sum(len(poly.vertices) - 2 for poly in ob.data.polygons)
    strands = _hair_copy_without_morphs(ob)
    # Crowd meshes use one shared hair draw call, plus the independent bow.
    # Near layers have the same material maps but distinct blend-sort groups.
    hair_slots = {
        i for i, material in enumerate(strands.data.materials)
        if not material.name.endswith("_tie")
    }
    hair_slot = min(hair_slots)
    for poly in strands.data.polygons:
        if poly.material_index in hair_slots:
            poly.material_index = hair_slot
    _decimate_hair(strands, min(1.0, 2100 / tris))
    opts = {"tone": hair_roots.tone(strands), "part": "center"}
    if sid == "polybit-pony":
        opts = {"tone": hair_roots.tone(strands), "tie": (0.07, -0.05)}
    roots = hair_roots.cap(ctx, scalp, sid, opts)
    twin = hair_built._join(strands, roots)
    twin.name = twin.data.name = f"Hair_{sid}@lo"
    return twin


def _finish(ctx, parts, scalp):
    """Roots for every near model (hair_roots.py), then the root-to-tip
    shading every style gets but one that keeps its source's textures
    (refit_hair's `textures`, or source materials here): their own light is
    baked in already."""
    out = []
    for ob in parts:
        sid = ob.name.split("_", 1)[1]
        if not sid.endswith("@lo"):
            ob, shift = hair_roots.apply(ctx, ob, sid, scalp)
            print(f"roots {sid}: settled {shift * 1000:.1f} mm", flush=True)
        if sid == "barbarian-long" and ctx.SUFFIX == "" and np.isfinite(refit_hair.FULL):
            refit_hair.clear_barbarian_collar(ob)
        if sid == "barbarian-long" and ob.data.shape_keys:
            # The fitted root cap brings its own facial keys. The runtime
            # already prunes these from all hair meshes.
            for key in list(ob.data.shape_keys.key_blocks)[1:]:
                if key.name.startswith(("eye", "nose", "lips", "blink", "smile", "gurn", "cheeks", "jaw", "plus")):
                    ob.shape_key_remove(key)
        out.append(ob)
        if sid == "braided-pigtails":
            out.append(_pigtail_distance_twin(ctx, ob, scalp))
        if sid == "curly-taper":
            out.append(_taper_distance_twin(ctx, ob))
        if sid == "ringlet-afro":
            # Keep the distant crown covered behind its simplified ringlets.
            twin = _decimated_hair_copy(ob, 0.027)
            roots = hair_roots.cap(ctx, scalp, sid, {"tone": hair_roots.tone(twin), "babies": 0})
            joined = hair_built._join(twin, roots)
            joined.name = joined.data.name = "Hair_ringlet-afro@lo"
            out.append(joined)
        if sid == "spiral-curls":
            out.append(_spiral_distance_twin(ob))
        if sid == "messy-quiff":
            out.append(_spiral_distance_twin(ob, sid, 0.04))
        if sid == "coils":
            out.append(_spiral_distance_twin(ob, sid, 0.0065))
        if sid == "kinky-puff":
            out.append(_spiral_distance_twin(ob, sid, 0.0085))
        if sid == "mid-curly":
            out.append(_spiral_distance_twin(ob, sid, 0.035))
        if sid == "curly-bob":
            out.append(_spiral_distance_twin(ob, sid, 0.075))
        if sid in ("polybit-waves", "polybit-pony"):
            out.append(_polybit_distance_twin(ctx, ob, scalp, sid))
    for ob in out:
        sid = ob.name.split("_", 1)[1]
        if not any(m.name.startswith("hair_original_") for m in ob.data.materials) and not refit_hair.STYLES.get(sid, {}).get("textures"):
            shade_strands(ctx, ob)
    return out


def build(ctx):
    """Builds every hair style (or the HAIR_ONLY subset) and returns the
    finished objects, near models and "@lo" far twins, ready to bind."""
    only = [n for n in os.environ.get("HAIR_ONLY", "").split(",") if n]
    scalp = hair_built.Scalp(ctx)
    mats = {
        "solid": bpy.data.materials.new("hair_solid"),
        "strand": strands.material("hair_strands"),
    }
    make = builders()
    # HAIR_ONLY=hijab,bob builds just those (fast; HAIR_ONLY=packs the pack
    # styles); a name that isn't a style but is a fetched MakeHuman hair
    # builds that hair, to try it on
    ids = list(pack_hair.STYLES) if only == ["packs"] else only or list(make)
    out = []
    for n in ids:
        out += make[n](ctx, mats) if n in make else [proxy_hair(ctx, n)]
    return _finish(ctx, out, scalp)
