"""Product renders (side, three-quarter, lace close-up) of the shipped sneaker GLB.

blender -b --factory-startup --python render.py -- <glb> <outdir> [tier]
Imports the GLB (so the render shows exactly what ships), lookdev.studio('product'), fast_preview tier.
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
import fast_preview as fp  # noqa: E402
import lookdev  # noqa: E402

VIEWS = {  # name: (azimuth deg from -Y, elevation deg, distance m, target xyz, lens mm)
    "side": (0, 6, 0.8, (0.145, 0, 0.05), 85),
    "threequarter": (-38, 22, 0.78, (0.145, 0, 0.045), 85),
    "laces": (-25, 38, 0.36, (0.15, 0, 0.09), 85),
}


def main() -> None:
    """Import the shipped GLB and render the three product views plus a transparent side cut-out."""
    a = sys.argv[sys.argv.index("--") + 1 :]
    glb, out, tier = a[0], Path(a[1]), (a[2] if len(a) > 2 else "draft")
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    bpy.ops.import_scene.gltf(filepath=glb)
    sc = bpy.context.scene
    for o in sc.objects:  # glTF Y-up import already converted; sit the sole on the floor
        if o.type == "MESH":
            o.rotation_euler[2] = math.pi / 2 * 0  # keep +X toe
    bpy.ops.mesh.primitive_plane_add(size=60)
    floor = bpy.context.active_object
    fm = bpy.data.materials.new("floor")
    fm.use_nodes = True
    fm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.8, 0.8, 0.8, 1)
    fm.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.5
    floor.data.materials.append(fm)
    lookdev.studio(sc, "product")
    sc.render.resolution_x, sc.render.resolution_y = 1600, 1000
    sc.view_settings.view_transform = "AgX"
    cam_d = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_d)
    sc.collection.objects.link(cam)
    sc.camera = cam
    for name, (az, el, dist, tgt, lens) in VIEWS.items():
        cam_d.lens = lens
        t = Vector(tgt)
        r = math.radians
        cam.location = t + Vector((math.sin(r(az)) * math.cos(r(el)), -math.cos(r(az)) * math.cos(r(el)), math.sin(r(el)))) * dist
        cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
        fp.apply_fast_preview(sc, tier)
        print(name, "s", fp.timed_render(sc, out / f"{name}.png", tier))
    # cut-out side view (alpha = model mask) for the appearance critic
    floor.hide_render = True
    sc.render.film_transparent = True
    t_ = VIEWS["side"]
    cam_d.lens = t_[4]
    cam.location = Vector(t_[3]) + Vector((0, -t_[2], math.sin(math.radians(t_[1])) * t_[2]))
    cam.location.y = -math.cos(math.radians(t_[1])) * t_[2]
    cam.rotation_euler = (Vector(t_[3]) - cam.location).to_track_quat("-Z", "Y").to_euler()
    fp.timed_render(sc, out / "side_cut.png", tier)


main()
