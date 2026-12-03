"""Bake the high-poly sneaker onto a game mesh, export the GLB, save a .blend for renders.

blender -b --factory-startup --python ship.py -- <outdir> [bake_size]
Outputs <outdir>/sneaker.glb (+ .opt.glb), sneaker_low.blend, baked PNGs, and prints tris/materials.
"""

from __future__ import annotations

import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bake_pipeline as bp  # noqa: E402
import build as sb  # noqa: E402
import export_pipeline as ep  # noqa: E402


def join(objs: list[bpy.types.Object], name: str) -> bpy.types.Object:
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    with bpy.context.temp_override(selected_editable_objects=objs, active_object=objs[0], selected_objects=objs, object=objs[0]):
        bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def main() -> None:
    a = sys.argv[sys.argv.index("--") + 1 :]
    out, size = a[0], int(a[1]) if len(a) > 1 else 2048
    sb.clear()
    high = join(sb.build("high")["parts"], "sneaker_high")
    low = join(sb.build("low")["parts"], "sneaker")
    # one atlas: all low parts get one material slot, then a smart UV unwrap with island margin
    low.data.materials.clear()
    low.data.materials.append(bpy.data.materials.new("MI_sneaker"))
    for p in low.data.polygons:
        p.material_index = 0
    with bpy.context.temp_override(active_object=low, object=low, selected_objects=[low], selected_editable_objects=[low]):
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004)
        bpy.ops.object.mode_set(mode="OBJECT")
    print("HIGH polys", len(high.data.polygons), flush=True)
    res = bp.bake_high_to_low([high], low, size, out, name="sneaker", extrusion=0.004, max_ray_distance=0.012, ao_samples=24)
    print("bake stats", res["stats"])
    high.hide_render = True
    tris = sum(len(p.vertices) - 2 for p in low.data.polygons)
    print("LOW tris", tris, "materials", len(low.data.materials))
    exp = ep.export_glb([low], str(Path(out) / "sneaker.glb"))
    print("export", exp)
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(out) / "sneaker_low.blend"))


main()
