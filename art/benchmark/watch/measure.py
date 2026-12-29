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

# Millimeters per pixel of the spec mask and the ortho silhouette render.
MPP = 0.1  # mm per px
# Mask size in pixels (square): 560 px at 0.1 mm covers 56 mm.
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
    # side view: measured thickness of the case + crystal against the 11 mm spec
    fs = rm.Frame(N, N, MPP, (N / 2, N * 0.8), "side")
    sm = rm.render_silhouette([*case, parts.glass], fs)
    rows = np.where(sm.any(axis=1))[0]
    cols = np.where(sm.any(axis=0))[0]
    res["side_thickness_mm"] = float((rows.max() - rows.min() + 1) * MPP)
    res["side_lug_to_lug_mm"] = float((cols.max() - cols.min() + 1) * MPP)
    # appearance: dial disc (inside the bezel, 72 percent of case radius) of photo vs render
    ph = rm.load_image(photo)
    cx, cy, rx, ry = 768 * 1.28, 1026 * 1.28, 336 * 1.28 * 0.72, 313 * 1.28 * 0.72
    h, w = ph.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    pm = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 <= 1
    x0, x1, y0, y1 = int(cx - rx), int(cx + rx), int(cy - ry), int(cy + ry)
    rm.save_image(outd / "photo_crop.png", ph[y0:y1, x0:x1])
    img, alpha = appearance._load(render)
    ys, xs = np.where(alpha > 0.5)
    ccx, ccy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
    # the case disc is 40 of 44 mm of the alpha bbox width (lugs and crown stick out): use bbox height 47 mm
    r_px = (ys.max() - ys.min()) / 47.0 * 20.0 * 0.72
    hh, ww = alpha.shape
    my, mx = np.mgrid[0:hh, 0:ww]
    mm_ = (mx - ccx) ** 2 + (my - ccy) ** 2 <= r_px**2
    cy0, cy1, cx0, cx1 = int(ccy - r_px), int(ccy + r_px), int(ccx - r_px), int(ccx + r_px)
    rm.save_image(outd / "render_crop.png", img[cy0:cy1, cx0:cx1])
    mref, mmdl = pm[y0:y1, x0:x1], mm_[cy0:cy1, cx0:cx1]
    rep = appearance.report(outd / "photo_crop.png", outd / "render_crop.png", mask_ref=mref, mask_model=mmdl)
    res["appearance_verdict"] = appearance.verdict(rep)
    res["palette_delta"] = rep["palette"]["delta"]
    res["ratios"] = {k: float(v) for k, v in rep["ratios"].items()}
    appearance.write_report_png(outd / "appearance.png", outd / "photo_crop.png", outd / "render_crop.png", rep, mask_ref=mref, mask_model=mmdl)
    (outd / "measure.json").write_text(json.dumps(res, indent=1, default=float))
    print("@@MEASURE", json.dumps(res, default=float)[:1500])


main()
