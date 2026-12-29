"""Render the watch (high or shipped GLB) in the product studio: front, three-quarter, macro.

    blender -b --factory-startup --python render.py -- <tier> <out_dir> [high|glb:<path>] [views,comma]

The watch stands upright (12 o'clock up, face toward -Y) on a floor, strap loop behind it.
"""

from __future__ import annotations

import math
import os
import sys
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[2] / "art/lib"), str(HERE.parents[2] / "art/lib/blender")]
import fast_preview  # noqa: E402
import lookdev  # noqa: E402

import build  # noqa: E402

# name: (azimuth deg from -Y, elevation deg, focal-point mm (x, y, z in watch frame), distance mm, lens mm)
VIEWS = {
    "front": (0, 0, (0, 0, 9), 330, 85),
    "three_quarter": (38, 18, (0, -8, 3), 300, 85),
    "side": (90, 0, (0, 0, 5), 330, 85),
    "macro": (-18, 22, (-4, 4, 9), 95, 100),
}


def stand(objs: list[bpy.types.Object]) -> float:
    """Rotate objects 90 deg about X (face to -Y, 12 up) and drop them onto z=0. Returns the shift (m)."""
    root = bpy.data.objects.new("watch_root", None)
    bpy.context.scene.collection.objects.link(root)
    for o in objs:
        o.parent = root
    root.rotation_euler = (math.radians(90), 0, 0)
    bpy.context.view_layer.update()
    zmin = min((o.matrix_world @ Vector(c)).z for o in objs for c in o.bound_box)
    root.location.z = -zmin
    bpy.context.view_layer.update()
    return -zmin


def main() -> None:
    """Build or import the watch, stand it on a floor and render the requested views."""
    argv = sys.argv[sys.argv.index("--") + 1:]
    tier, out_dir = argv[0], Path(argv[1])
    src = argv[2] if len(argv) > 2 else "high"
    names = argv[3].split(",") if len(argv) > 3 else list(VIEWS)
    out_dir.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    pre = set(bpy.data.objects)
    if src == "high":
        p = build.build("high")
        objs = p.body + ([p.glass] if p.glass else [])
    else:
        bpy.ops.import_scene.gltf(filepath=src.split(":", 1)[1])
        objs = [o for o in bpy.data.objects if o not in pre and o.type == "MESH"]
    for o in pre:
        bpy.data.objects.remove(o)  # factory cube/camera/light
    objs = [o for o in objs if o.name in bpy.data.objects]
    shift = stand(objs)
    floor_mat = bpy.data.materials.new("floor")
    floor_mat.use_nodes = True
    fb = floor_mat.node_tree.nodes["Principled BSDF"]
    fb.inputs["Base Color"].default_value = (0.55, 0.55, 0.56, 1)
    fb.inputs["Roughness"].default_value = 0.35
    bpy.ops.mesh.primitive_plane_add(size=2.0, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.data.materials.append(floor_mat)
    floor.is_shadow_catcher = os.environ.get("WATCH_ALPHA") == "1"  # alpha stays the watch mask
    lookdev.studio(scene, "product", strength=1.0, ambient=0.3)
    scene.view_settings.view_transform = "AgX"
    scene.render.film_transparent = os.environ.get("WATCH_ALPHA") == "1"
    scene.render.resolution_x, scene.render.resolution_y = 1280, 960
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    for name in names:
        az, el, foc, dist, lens = VIEWS[name]
        f = Vector((foc[0], -foc[2], foc[1])) * 0.001  # watch frame (x,y,z) -> world after the 90 deg X turn
        f.z += shift
        a, e = math.radians(az), math.radians(el)
        d = dist * 0.001
        cam.location = f + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * d
        cam.rotation_euler = (f - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = lens
        cam.data.clip_start, cam.data.clip_end = 0.01, 5
        cam.data.dof.use_dof = name == "macro"
        cam.data.dof.focus_distance = d
        cam.data.dof.aperture_fstop = 8.0
        t = fast_preview.timed_render(scene, out_dir / f"{name}.png", tier)
        print(f"@@RENDER {name} {t:.1f}s", flush=True)


if __name__ == "__main__":
    main()
