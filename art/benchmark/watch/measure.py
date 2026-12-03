"""Measure the watch against references: spec-mask silhouette IoU and appearance vs a photo crop.

    blender -b --factory-startup --python measure.py -- <photo.png> <front_alpha_render.png> <out_dir>

No clean orthographic photo of a plain steel watch was found on Commons (see SKILL_GAPS.md), so the
silhouette check uses a spec mask (40 mm case, 47 mm lug-to-lug, 19.6 mm strap gap) built without
Blender and compared to the rendered ortho silhouette of the actual mesh with ref_match. The
appearance check compares the render with a hand-cropped disc of the Seiko 5 photo (CC BY-SA 4.0).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[2] / "art/lib/blender")]
import appearance  # noqa: E402
import ref_match as rm  # noqa: E402

import build  # noqa: E402

MPP = 0.1  # mm per px
N = 560


def spec_front() -> np.ndarray:
    """Front-view mask from the spec: bezel disc r=20.5, four lugs, crown."""
    yy, xx = np.mgrid[0:N, 0:N]
    x = (xx - N / 2) * MPP
    y = (N / 2 - yy) * MPP
    disc = x * x + y * y <= 20.5**2
    lugs = (np.abs(y) <= 23.5) & (np.abs(x) >= 9.8) & (np.abs(x) <= 13.4) & (np.abs(y) >= 15)
    crown = (x >= 19) & (x <= 23.6) & (np.abs(y) <= 2.1)
    return disc | lugs | crown


def main() -> None:
    photo, render, out = sys.argv[sys.argv.index("--") + 1:][:3]
    outd = Path(out)
    outd.mkdir(parents=True, exist_ok=True)
    parts = build.build("high")
    case = [o for o in parts.body if o.name in ("case", "bezel", "lugs", "crown")]
    fr = rm.Frame(N, N, MPP, (N / 2, N / 2), "front")
    mdl = rm.render_silhouette(case, fr)
    ref = spec_front()
    cm = rm.compare_masks(ref, mdl, MPP)
    rm.write_diff_png(outd / "front_diff.png", ref, mdl)
    res: dict[str, object] = {"front_iou_spec": cm["iou"], "front": {k: float(v) for k, v in cm.items()}}
    # appearance: photo disc crop vs render crop
    ph = rm.load_image(photo)
    cx, cy, rx, ry = 768 * 1.28, 1026 * 1.28, 336 * 1.28, 313 * 1.28
    h, w = ph.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    pm = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 <= 1
    x0, x1, y0, y1 = int(cx - rx), int(cx + rx), int(cy - ry), int(cy + ry)
    rm.save_image(outd / "photo_crop.png", ph[y0:y1, x0:x1])
    rep = appearance.report(outd / "photo_crop.png", render, mask_ref=pm[y0:y1, x0:x1])
    res["appearance_verdict"] = appearance.verdict(rep)
    res["palette_delta"] = rep["palette"]["delta"]
    res["ratios"] = {k: float(v) for k, v in rep["ratios"].items()}
    appearance.write_report_png(outd / "appearance.png", outd / "photo_crop.png", render, rep, mask_ref=pm[y0:y1, x0:x1])
    (outd / "measure.json").write_text(json.dumps(res, indent=1, default=float))
    print("@@MEASURE", json.dumps(res, default=float)[:1500])


main()
