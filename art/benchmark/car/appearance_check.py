"""Appearance report: shipped front-3/4 render against a Wikimedia Commons photo (never committed).

    blender -b --factory-startup --python appearance_check.py -- <ref.jpg> <after_front34.png> <out.json>

Both masks are hand polygons (px) around the car so floor and backdrop stay out of the statistics.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "art" / "lib" / "blender"))
import appearance  # noqa: E402
import ref_match  # noqa: E402

ref, png, out = sys.argv[sys.argv.index("--") + 1:]
# Image row 0 is the top; polygon_mask takes (x, y) in pixel coordinates of an image of `shape` (h, w).
REF_POLY = [(105, 350), (120, 300), (300, 230), (520, 105), (700, 85), (1060, 120), (1180, 330), (1180, 420),
            (1060, 500), (560, 590), (300, 560), (105, 500)]
MDL_POLY = [(100, 215), (110, 240), (150, 180), (260, 100), (460, 82), (500, 140), (505, 235), (470, 255),
            (330, 340), (200, 335), (105, 320)]
mr = ref_match.polygon_mask(REF_POLY, (667, 1280))
mm = ref_match.polygon_mask(MDL_POLY, (400, 640))
rep = appearance.report(ref, png, mask_ref=mr, mask_model=mm)
Path(out).write_text(json.dumps(rep, indent=1, default=str))
print("@@VERDICT", json.dumps(appearance.verdict(rep), default=str))
print("@@DELTA", rep["palette"]["delta"], json.dumps(rep["ratios"], default=str), rep["warnings"])
