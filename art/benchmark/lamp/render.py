"""Render helpers for the lamp benchmark (studio and dark-room views, joint close-ups).

CLI (Blender): ``blender -b --factory-startup --python render.py -- <in.glb|in.gltf> <out_prefix>
[--mode studio|dark] [--views az:el,az:el] [--target x,y,z --dist m] [--pose node=axis:deg,...] [--res 768]``

The input is imported with the glTF importer, so what is rendered is what a game loads (node
hierarchy included). ``--pose`` rotates named nodes about a local axis (``upper_arm=X:30``).
``render_rig.studio_render`` is not used because it reads stale ``bound_box`` values after
transforms (the lamp renders off-frame); bounds here come from ``kitbash.world_bbox``.
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "art/lib/blender"))
import kitbash  # noqa: E402
import render_rig  # noqa: E402


def meshes() -> list[bpy.types.Object]:
    """All mesh objects currently in the scene (before any studio objects exist)."""
    return [o for o in bpy.context.scene.objects if o.type == "MESH" and not o.name.startswith("STUDIO_")]


ROLES = ("lamp_base", "lower_arm", "upper_arm", "head", "bulb")


def role_bboxes() -> dict[str, list[list[float]]]:
    """World bbox (m) of every mesh grouped by its nearest ancestor named like a lamp role.

    The optimizer adds anonymous child nodes that carry the meshes, so a mesh is credited to the
    named joint above it (importer suffixes like ``head.001`` are tolerated).
    """
    groups: dict[str, list[bpy.types.Object]] = {}
    for o in meshes():
        n: bpy.types.Object | None = o
        while n is not None and n.name.split(".")[0] not in ROLES:
            n = n.parent
        if n is not None:
            groups.setdefault(n.name.split(".")[0], []).append(o)
    out = {}
    for role, objs in groups.items():
        lo, hi = kitbash.world_bbox(objs)
        out[role] = [[round(v, 5) for v in lo], [round(v, 5) for v in hi]]
    return out


def pose(spec: str) -> None:
    """Apply ``node=AXIS:deg,...`` rotations (relative to the node's rest rotation, in its own axes)."""
    for item in filter(None, spec.split(",")):
        name, rest = item.split("=")
        axis, deg = rest.split(":")
        ob = bpy.data.objects[name]
        ob.rotation_mode = "XYZ"
        idx = "XYZ".index(axis)
        ob.rotation_euler[idx] += math.radians(float(deg))
    bpy.context.view_layer.update()


def _dark_room(center: Vector, r: float, floor_z: float) -> None:
    """Dim room: dark floor and back wall, black world, one faint cool fill so shapes stay readable."""
    render_rig._clear_studio()
    mat = bpy.data.materials.new("STUDIO_room")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.35, 0.33, 0.3, 1)
    mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.8
    for name, loc, rot, size in (
        ("floor", (center.x, center.y, floor_z), (0, 0, 0), 20 * r),
        ("wall", (center.x, center.y + 4 * r, floor_z + 2 * r), (math.pi / 2, 0, 0), 20 * r),
    ):
        bpy.ops.mesh.primitive_plane_add(size=size, location=loc, rotation=rot)
        ob = bpy.context.active_object
        ob.name = "STUDIO_" + name
        ob.data.materials.append(mat)
    bulbs = [o for o in bpy.data.objects if o.name.split(".")[0] == "bulb"]
    if bulbs:  # the game adds a point light at the bulb; Cycles only lights a room from a mesh emitter faintly
        lo, hi = kitbash.world_bbox([m for m in meshes() if m.parent is not None and m.parent.name.split(".")[0] == "bulb"] or bulbs)
        pl = bpy.data.lights.new("STUDIO_bulb_light", "POINT")
        pl.energy, pl.shadow_soft_size = 40.0, 0.02
        po = bpy.data.objects.new("STUDIO_bulb_light", pl)
        po.location = (lo + hi) / 2
        bpy.context.scene.collection.objects.link(po)
    render_rig._area("STUDIO_fill", center + Vector((-r * 3, -r * 3, r * 2)), center, 2.0 * r * r, r * 4)
    world = bpy.context.scene.world or bpy.data.worlds.new("w")
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.004, 0.005, 0.008, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0


def render_views(prefix: str, views: list[tuple[float, float]], mode: str = "studio", res: int = 768,
                 samples: int = 48, target: Vector | None = None, dist: float | None = None) -> list[str]:
    """Render each (azimuth, elevation) view to ``<prefix>_<i>.png``; azimuth 0 looks from -Y."""
    objs = meshes()
    lo, hi = kitbash.world_bbox(objs)
    center, r = (lo + hi) / 2, (hi - lo).length / 2
    if mode == "dark":
        _dark_room(center, r, lo.z - 0.001)
    else:
        render_rig._build_studio(center, r, lo.z - 0.001)
    render_rig._setup_render(res, samples)
    sc = bpy.context.scene
    cam_data = bpy.data.cameras.new("STUDIO_cam")
    cam_data.lens = 70
    cam = bpy.data.objects.new("STUDIO_cam", cam_data)
    sc.collection.objects.link(cam)
    sc.camera = cam
    aim = target if target is not None else center
    d = dist if dist is not None else r / math.sin(math.atan(18.0 / 70.0)) * 1.15
    paths = []
    for i, (az, el) in enumerate(views):
        a, e = math.radians(az), math.radians(el)
        cam.location = aim + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * d
        cam.rotation_euler = (aim - cam.location).to_track_quat("-Z", "Y").to_euler()
        path = f"{prefix}_{i}.png"
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        paths.append(path)
    return paths


def _cli(argv: list[str]) -> None:
    """Parse the CLI options (see the module docstring), import the GLB, pose it and render."""
    opts = {"--mode": "studio", "--views": "35:20", "--target": "", "--dist": "", "--pose": "", "--res": "768"}
    pos = [a for a in argv if not a.startswith("--")]
    for k in opts:
        if k in argv:
            opts[k] = argv[argv.index(k) + 1]
            pos = [p for p in pos if p != opts[k]]
    kitbash.clean_scene()
    bpy.ops.import_scene.gltf(filepath=pos[0])
    if opts["--pose"]:
        pose(opts["--pose"])
    views = [(float(v.split(":")[0]), float(v.split(":")[1])) for v in opts["--views"].split(",")]
    target = Vector(float(x) for x in opts["--target"].split(",")) if opts["--target"] else None
    dist = float(opts["--dist"]) if opts["--dist"] else None
    print("RENDERED", render_views(pos[1], views, opts["--mode"], int(opts["--res"]), 48, target, dist))


if __name__ == "__main__":
    _cli(sys.argv[sys.argv.index("--") + 1:])
