"""Appearance report: shipped front-3/4 render against a Wikimedia Commons photo (never committed).

    blender -b --factory-startup --python appearance_check.py -- <ref.jpg> <after_front34.png> <out.json>

Reference: "Federal Style Home" (Commons, CC BY 2.0, Flickr), a brick two-story with white trim and sash windows.
Both masks are hand polygons (px) around the brick block so sky, trees and lawn stay out of the statistics.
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
REF_POLY = [(390, 250), (780, 215), (950, 240), (950, 610), (745, 640), (390, 590)]
MDL_POLY = [(130, 160), (535, 150), (540, 330), (420, 392), (145, 300)]
mr = ref_match.polygon_mask(REF_POLY, (819, 1280))
mm = ref_match.polygon_mask(MDL_POLY, (400, 640))
rep = appearance.report(ref, png, mask_ref=mr, mask_model=mm)
verdict = appearance.verdict(rep)
Path(out).write_text(json.dumps({"verdict": verdict, "report": rep}, indent=1, default=str))
print("@@APPEARANCE", json.dumps(verdict))
