"""Appearance report of the transparent side render against the reference photo crop.

Usage: blender -b --factory-startup --python art/benchmark/mug/appearance_check.py -- photo.png mask.png render.png out.png report.json
The photo mask is the prepped silhouette (handle window open); the render mask is its alpha channel.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
import appearance as ap  # noqa: E402
import ref_match as rm  # noqa: E402

photo, mask_png, render, out_png, out_json = sys.argv[sys.argv.index("--") + 1 :][:5]
mask = rm.load_image(mask_png)[..., 0] > 0.5
rep = ap.report(photo, render, mask_ref=mask)
ap.write_report_png(out_png, photo, render, rep, mask_ref=mask)
hints = ap.verdict(rep)
for h in hints:
    print("HINT", h)
print("DELTA", rep["palette"]["delta"], "WORST", rep["palette"]["worst"])
print("RATIOS", {k: round(float(v), 3) for k, v in rep["ratios"].items()})
Path(out_json).write_text(json.dumps({"delta": float(rep["palette"]["delta"]), "ratios": {k: float(v) for k, v in rep["ratios"].items()}, "hints": hints}, indent=1))
