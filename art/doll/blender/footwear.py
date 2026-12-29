"""Fits the downloaded MakeHuman footwear, legwear, hats and bags to the doll.

Imported by build_doll.py (needs Blender's bpy), not run on its own. Reads the
pinned styles from src/footwear.json (fetched by fetch_footwear.py), fits each
through proxies.build for the female and male rigs, keeps the source colors,
and records how far each sole sits below the floor ("lift") so the client can
stand the doll on it. Also holds tuck_foot and garment_pose, which carry the
heeled-foot pose to the shoe and to socks/hems.
"""

import json
import os
from pathlib import Path

import numpy as np
from mathutils.kdtree import KDTree

import proxies

SOURCES = Path(__file__).parent / "src" / "footwear.json"
# Styles that leave the foot visible: the foot is not tucked toward the axis.
OPEN = {"flip-flops", "gladiator-sandals", "slingback-heels"}
LOW_TOE = 0.01  # metres a toe box must sit under the toe joint to lower the foot's axis (tuck_foot)


def closed(name):
    """True for shoes that enclose the foot."""
    return name not in OPEN


def tuck_foot(ctx, coords, shoe=None):
    """Move the part below the ankle toward the foot's lengthwise axis.

    `shoe` (its vertices) lowers the axis's toe end into the shoe's toe
    box where that box sits well under the toe joint: a heeled
    boot's does, and the toes pulled toward the flat foot's joint stayed
    out through its instep (#769)."""
    bones = ctx.rig.data.bones
    move = np.zeros_like(coords)
    for side, selected in (("Left", coords[:, 0] > 0), ("Right", coords[:, 0] <= 0)):
        ankle = np.array(bones[f"mixamorig:{side}Foot"].head_local)
        toe = np.array(bones[f"mixamorig:{side}ToeBase"].head_local)
        lowered = False
        if shoe is not None:
            # the shoe's column straight above and below the toe joint
            column = shoe[np.hypot(shoe[:, 0] - toe[0], shoe[:, 1] - toe[1]) < 0.015, 2]
            # only a box well under the joint (a heel's): sneakers and the
            # platform boots sit a few mm low and keep the old pull
            if len(column) >= 3 and (column.min() + column.max()) / 2 < toe[2] - LOW_TOE:
                # a third of the way up the box, not its middle: the vamp of
                # the man's block heels dips below a line to the middle
                toe[2], lowered = column.min() + (column.max() - column.min()) / 3, True
        points = coords[selected]
        axis = toe - ankle
        along = np.clip((points - ankle) @ axis / (axis @ axis), 0.12, 1.0)
        center = ankle + along[:, None] * axis
        pull = 0.8 * np.clip((ankle[2] - points[:, 2]) / 0.05, 0, 1)
        if lowered:
            # the top of the foot is only a few cm under the ankle: in a low
            # toe box it goes all the way onto the axis (inside the box) from
            # mid-foot on, or it stays out through the instep
            ramp = np.clip((along - 0.25) / 0.25, 0, 1) * np.clip((ankle[2] - points[:, 2]) / 0.005, 0, 1)
            pull = np.maximum(pull, ramp)
        move[selected] = (center - points) * pull[:, None]
    return move



def build(ctx, male, skin):
    """Yield (object, foot-pose delta or None) for every style in footwear.json.

    Spec entries per style: strings are source folders (female, then male
    last), a float is the decimate ratio, True marks a hi-detail/cover style.
    Keeps source colors and records the depth of each sole below the floor.
    """
    packs = json.loads(SOURCES.read_text())
    for pack, styles in packs.items():
        kind = (
            "Hat" if pack.startswith("hats")
            else "Legwear" if pack.startswith("underwear")
            else "Bag" if pack.startswith("equipment")
            else "Shoes"
        )
        for name, spec in styles.items():
            sources = [entry for entry in spec if isinstance(entry, str)]
            high_detail = os.environ.get("DOLL_DETAIL") == "high" and any(entry is True for entry in spec)
            ratio = 1.0 if high_detail else next((entry for entry in spec if isinstance(entry, float)), 1.0)
            source = sources[-1] if male else sources[0]
            folder = Path(proxies.ASSETS) / "clothes" / source
            definition, = folder.glob("*.mhclo")
            material, = folder.glob("*.mhmat")
            texture = next(
                line.split(maxsplit=1)[1]
                for line in material.read_text().splitlines()
                if line.startswith("diffuseTexture ")
            ).strip()
            texture_path = folder / texture
            if not texture_path.is_file():
                # Some packs rename the only diffuse image without updating
                # the material's filename (Heroine boots 4).
                candidates = [p for p in folder.iterdir() if p.suffix.lower() in (".png", ".jpg", ".jpeg")]
                if len(candidates) == 1:
                    texture_path = candidates[0]
            image = proxies.detail_texture(
                str(texture_path.relative_to(proxies.ASSETS)), 1024 if high_detail else 512, keep_colour=kind == "Shoes"
            )
            pose = folder / "heels.target"
            delta = ctx.foot_pose(pose) if pose.is_file() else None
            sheer = name == "sheer-tights"
            obj = proxies.build(
                ctx,
                f"{kind}_{name}",
                str(definition.relative_to(proxies.ASSETS)),
                proxies.textured(f"{kind.lower()}_{name}", image),
                ratio=ratio,
                snug=0.15 if delta is not None else (0.045 if kind == "Shoes" or sheer else 0.0),
                fit_delta=delta,
                skin=skin if sheer else None,
            )
            if any(entry is True for entry in spec):
                obj["cover"] = True
            if name in ("thorn-crown", "xmas-cap", "bag-on-head"):
                # Some community hats sit inside the shaped scalp. Move
                # the cloth outward while keeping every body and head key.
                from doll_outfits import clear_skin, sync_keys
                coords = np.array([v.co[:] for v in obj.data.vertices])
                if name in ("xmas-cap", "bag-on-head"):
                    # Ease the complete shell as well as its vertices so
                    # long triangles cannot cut across the skull.
                    center = (coords.min(axis=0) + coords.max(axis=0)) / 2
                    coords = center + (coords - center) * 1.12
                coords = clear_skin(ctx, coords, 0.009)
                obj.data.vertices.foreach_set("co", coords.ravel())
                sync_keys(obj, coords)
            if kind == "Shoes":
                obj["lift"] = max(0, -min(v.co.z for v in obj.data.vertices))
            yield obj, None if delta is None else ctx.to_blender(delta, offset=False)


def garment_pose(ctx, delta):
    """Return move(coords) carrying the skin's foot pose to socks and hems.

    Each point within `reach` (4.5 cm) above the posed skin takes the
    inverse-distance-weighted delta of its 3 nearest body vertices, fading
    to zero with distance.
    """
    src = sorted({i for face in ctx.FACES["body"] for i in face})
    tree = KDTree(len(src))
    for i in src:
        tree.insert(ctx.PB[i], i)
    tree.balance()
    active = ctx.PB[src][np.any(delta[src], axis=1)]
    high = active[:, 2].max()
    reach = 0.045

    def move(coords):
        posed = coords.copy()
        for i in np.flatnonzero(coords[:, 2] <= high + reach):
            near = tree.find_n(coords[i], 3)
            weights = np.array([1 / max(dist, 1e-4) for _, _, dist in near])
            local = np.average(delta[[j for _, j, _ in near]], axis=0, weights=weights)
            posed[i] += local * max(0, 1 - near[0][2] / reach)
        return posed

    return move
