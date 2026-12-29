"""Ship stage of the chair benchmark: UV, high-to-low bake, GLB export + optimize, QA, final renders, appearance.

Called from stages.run_stage. Writes work files to `out`, renders to /tmp/benchmark/chair/,
and `report_data.json` in `out` (merged into report.json by hand at the end).
"""

from __future__ import annotations

import json
import os
import subprocess
from typing import Any

import bpy
import numpy as np

import appearance
import stages
from bake_pipeline import bake_high_to_low
from export_pipeline import export_glb

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
# Review renders and the reference photo live outside the repo.
RENDERS = "/tmp/benchmark/chair"
REF_PHOTO = os.path.join(RENDERS, "refs", "r1", "ref.jpg")
# Square bake atlas size in pixels.
BAKE_SIZE = 1024


def unwrap(low: Any) -> None:
    """Smart UV project with generous margins (non-overlapping islands for the bake)."""
    bpy.ops.object.select_all(action="DESELECT")
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    with bpy.context.temp_override(active_object=low, selected_objects=[low], selected_editable_objects=[low], object=low):
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.003, area_weight=0.6)
        bpy.ops.object.mode_set(mode="OBJECT")


def run(highs: list[Any], low: Any, mats: dict[str, Any], out: str) -> None:
    """Bake, export, QA, render, report."""
    unwrap(low)
    iou = stages.front_iou(low)
    print("IOU", json.dumps(iou))
    res = bake_high_to_low(highs, low, BAKE_SIZE, out, name="chair", extrusion=0.012, max_ray_distance=0.04, ao_samples=24)
    print("BAKE_STATS", json.dumps(res["stats"]))
    glb = os.path.join(out, "chair.glb")
    info = export_glb([low], glb)
    print("EXPORT", json.dumps(info))
    opt = info.get("optimized") or glb
    qa = subprocess.run(["node", os.path.join(REPO, "art/lib/blender/qa_glb.mjs"), opt, "--max-tris", "8000", "--max-materials", "4"], capture_output=True, text=True, check=False)
    print("QA_OUT", qa.stdout[-1500:], qa.stderr[-500:])
    tris = sum(len(p.vertices) - 2 for p in low.data.polygons)
    data: dict[str, Any] = {"iou": iou, "tris": tris, "materials": len(low.data.materials), "glb_kb": info.get("opt_kb"), "raw_kb": info.get("raw_kb"), "qa_exit": qa.returncode, "qa_tail": qa.stdout[-400:]}

    # Final renders of the shipped low-poly (baked textures)
    stages.setup_scene()
    stages.set_visible([low], highs)
    shots = (("beauty", 25, 12, 2.45, (0, 0.05, 0.52), 70.0), ("threequarter", 55, 22, 2.5, (0, 0.05, 0.5), 70.0), ("closeup", 38, 14, 1.35, (0.1, 0.15, 0.8), 85.0))
    for name, az, el, dist, tgt, lens in shots:
        stages.camera(az, el, dist, tgt, lens, res=(960, 1200))
        stages.render(os.path.join(RENDERS, f"chair_{name}.png"), "review")
    # High-poly comparison at the beauty angle
    stages.set_visible(highs, [low])
    stages.camera(25, 12, 2.45, (0, 0.05, 0.52), 70.0, res=(960, 1200))
    stages.render(os.path.join(RENDERS, "chair_high_beauty.png"), "draft")

    # Appearance vs the reference photo (palette/finish; poses differ, so masks are auto)
    stages.set_visible([low], highs)
    sc = bpy.context.scene
    fl = bpy.data.objects.get(stages.FLOOR)
    if fl:
        fl.hide_render = True
    sc.render.film_transparent = True
    stages.camera(35, 20, 2.45, (0, 0.05, 0.52), 70.0, res=(960, 1200))
    png = os.path.join(RENDERS, "chair_appearance.png")
    stages.render(png, "draft")
    photo, _ = appearance._load(REF_PHOTO)
    # Reference mask: dark (black leather/mesh) pixels inside the chair's area of the photo
    # (monitors and desk leg excluded by box), since the photo has a cluttered background.
    dark = photo.min(axis=2) < 0.22
    box = np.zeros_like(dark)
    box[40:1330, 60:980] = True
    box[:430, 470:] = False
    mask_ref = dark & box
    rep = appearance.report(REF_PHOTO, png, mask_ref=mask_ref)
    data["appearance_verdict"] = appearance.verdict(rep)
    try:
        appearance.write_report_png(os.path.join(RENDERS, "appearance_report.png"), REF_PHOTO, png, rep, mask_ref=mask_ref)
    except Exception as e:  # noqa: BLE001 - report image is best-effort
        print("report png failed", e)
    data["appearance_report"] = json.loads(json.dumps(rep, default=lambda o: float(o) if hasattr(o, "__float__") else str(o)))
    with open(os.path.join(out, "report_data.json"), "w") as f:
        json.dump(data, f, indent=1, default=str)
    print("SHIP_DONE", json.dumps({k: v for k, v in data.items() if k != "appearance_report"}, default=str))
