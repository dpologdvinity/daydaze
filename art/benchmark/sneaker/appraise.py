"""Appearance report: cut-out side render vs the flipped reference photo (mask = traced outline).

blender -b --factory-startup --python appraise.py -- <side_cut.png> <ref_flipped.png> <outdir>
Prints the verdict hints and writes appearance.png (side-by-side crops, swatches, numbers).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import appearance as ap  # noqa: E402
import build as sb  # noqa: E402
import ref_match as rm  # noqa: E402


def main() -> None:
    """Score the cut-out side render against the flipped photo, using the traced outline as the reference mask."""
    a = sys.argv[sys.argv.index("--") + 1 :]
    frame = rm.Frame(1920, 1080, sb.S * 1000, (1919 - sb.X_HEEL_PX + 0.5, sb.Y_FLOOR_PX), "side")
    mask_ref = rm.rasterize_outline(sb.outline_world(), frame)
    rep = ap.report(a[1], a[0], mask_ref=mask_ref)
    for h in ap.verdict(rep):
        print("HINT:", h)
    ap.write_report_png(Path(a[2]) / "appearance.png", a[1], a[0], rep, mask_ref=mask_ref)
    (Path(a[2]) / "appearance.json").write_text(json.dumps(rep, default=lambda o: np.asarray(o).tolist() if hasattr(o, "__array__") else str(o), indent=1))


main()
