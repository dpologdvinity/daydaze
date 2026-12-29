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
    """Join objs into one object called name."""
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    with bpy.context.temp_override(selected_editable_objects=objs, active_object=objs[0], selected_objects=objs, object=objs[0]):
        bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


# Part names that go into the sole atlas; everything else goes into the upper atlas.
SOLE_PARTS = ("sole", "insole", "tread", "lugs")


def split_groups(parts: list[bpy.types.Object], tag: str) -> tuple[bpy.types.Object, bpy.types.Object]:
    """Join parts into (upper group, sole group) objects: each gets its own 1024 px atlas."""
    sole = [o for o in parts if o.name.split(".")[0] in SOLE_PARTS]
    upper = [o for o in parts if o not in sole]
    return join(upper, f"{tag}_upper"), join(sole, f"{tag}_sole")


def unwrap(ob: bpy.types.Object, mat_name: str) -> None:
    """Give the object one material and UV unwrap it for baking."""
    ob.data.materials.clear()
    ob.data.materials.append(bpy.data.materials.new(mat_name))
    for p in ob.data.polygons:
        p.material_index = 0
    with bpy.context.temp_override(active_object=ob, object=ob, selected_objects=[ob], selected_editable_objects=[ob]):
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004)
        bpy.ops.object.mode_set(mode="OBJECT")


def main() -> None:
    """Build high and low sneakers, bake, export the GLB and save a .blend into the out dir."""
    a = sys.argv[sys.argv.index("--") + 1 :]
    out, size = a[0], int(a[1]) if len(a) > 1 else 1024
    sb.clear()
    hu, hs = split_groups(sb.build("high")["parts"], "high")
    lu, ls = split_groups(sb.build("low")["parts"], "low")
    unwrap(lu, "MI_sneaker_upper")
    unwrap(ls, "MI_sneaker_sole")
    for hi_, lo_, nm in ((hu, lu, "upper"), (hs, ls, "sole")):
        print("HIGH polys", nm, len(hi_.data.polygons), flush=True)
        res = bp.bake_high_to_low([hi_], lo_, size, out, name=f"sneaker_{nm}", extrusion=0.004, max_ray_distance=0.012)
        print("bake stats", nm, res["stats"], flush=True)
        hi_.hide_render = True
    low = join([lu, ls], "sneaker")
    tris = sum(len(p.vertices) - 2 for p in low.data.polygons)
    print("LOW tris", tris, "materials", len(low.data.materials))
    exp = ep.export_glb([low], str(Path(out) / "sneaker.glb"))
    print("export", exp)
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(out) / "sneaker_low.blend"))


main()
