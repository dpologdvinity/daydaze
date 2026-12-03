"""Ship step for the watch: bake high -> low atlas, export GLB, QA.

    blender -b --factory-startup --python ship.py -- <out_dir> [size]

High (stitches, minute track, holes, knurls) and low are built in the same place; the low body is
joined into one UV-unwrapped mesh that gets a single baked atlas material; the crystal stays a
separate glass material (transmission cannot be baked). Result: 2 materials.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(HERE), str(ROOT / "art/lib"), str(ROOT / "art/lib/blender")]
import bake_pipeline  # noqa: E402
import export_pipeline  # noqa: E402

import build  # noqa: E402


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1:]
    out = Path(argv[0])
    size = int(argv[1]) if len(argv) > 1 else 2048
    out.mkdir(parents=True, exist_ok=True)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)  # factory cube, camera, light
    hi = build.build("high")
    highs = hi.body + [hi.glass]
    lo = build.build("low")
    for o in lo.body:
        o.name = "lo_" + o.name
    ctx = {"active_object": lo.body[0], "selected_editable_objects": lo.body, "selected_objects": lo.body}
    with bpy.context.temp_override(**ctx):
        bpy.ops.object.join()
    low = lo.body[0]
    low.name = "watch"
    for o in bpy.data.objects:
        o.select_set(o is low)
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004)
    bpy.ops.object.mode_set(mode="OBJECT")
    res = bake_pipeline.bake_high_to_low(
        [o for o in highs if o is not hi.glass], low, size, str(out), maps=("base", "normal", "orm", "emit"),
        name="watch", extrusion=0.0008, max_ray_distance=0.003, ao_samples=24)
    hi_set = set(highs)
    for o in hi_set:
        bpy.data.objects.remove(o)
    lo.glass.name = "crystal"
    info = export_pipeline.export_glb([low, lo.glass], str(out / "watch.glb"))
    rep = {"stats": res["stats"], "tris": build.tri_count([low, lo.glass]), "raw_kb": info["raw_kb"], "opt_kb": info["opt_kb"]}
    (out / "ship.json").write_text(json.dumps(rep, indent=1))
    print("@@SHIP", json.dumps(rep))
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "watch.blend"), copy=True)


main()
