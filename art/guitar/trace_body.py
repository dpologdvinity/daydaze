"""Trace the Stratocaster-type body outline from the front reference photo.

Reference (not committed): Wikimedia Commons "Fender Stratocaster body
(2008-10-13 14.01.14 by irish10567).jpg", CC BY 2.0, 1280 px thumbnail,
converted to PNG. Only the silhouette is measured; nothing is copied.

Calibration (photo pixels, measured by hand and by fret-line detection):
  - x: fret 10 at col 1244 and fret 22 at col 845 on a 648 mm scale
    -> 181.8 mm over 399 px = 0.4556 mm/px.
  - y: the photo is ~5% too wide, so the vertical scale is separate: the
    fingerboard at fret 12 is 52.4 mm wide = rows 412..533 -> 0.433 mm/px.
    Check: the traced body is 330.8 mm tall, a Stratocaster is 13 in (330 mm).
Origin = fret 17 line (col 985), board center line (row 473.5).

Run (prints BODY_OUTLINE_MM and GUARD_OUTLINE_MM for build_guitar.py):
    blender --background --factory-startup --python art/guitar/trace_body.py -- /path/front.png
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib" / "blender"))
import ref_match as rm

# Millimeters per photo pixel along x (fret 10 to fret 22 over 399 px).
MPP = 181.8 / 399
# Row stretch that makes the vertical scale match MPP (the photo is about 5 percent too wide).
RY = (52.4 / (533 - 412)) / MPP
# Origin in stretched photo pixels: fret 17 line, board center line.
ORIGIN = (985.0, 473.5 * RY)
CUT_COL = 985  # neck pocket line (fret 17); the neck band beyond it is not body


def main() -> None:
    photo = rm.resize_rows(rm.load_image(sys.argv[sys.argv.index("--") + 1]), RY)
    m = rm.silhouette_mask(photo, thresh=0.10)
    m[int(455 * RY):int(505 * RY), 40:70] = False  # strap pin, lower end
    m[int(250 * RY):int(282 * RY), 1098:1130] = False  # strap pin, horn
    m[int(408 * RY):int(545 * RY), CUT_COL:] = False  # neck band: the body ends at the pocket line
    m = rm.fill_holes(m)
    ctrl = rm.outline_from_mask(m, MPP, simplify_tol_mm=1.2, origin_px=ORIGIN, return_ctrl=True)[1]
    mm = np.round(ctrl * 1000, 1)
    print("ctrl points", len(mm), "x range", mm[:, 0].min(), mm[:, 0].max(), "y range", mm[:, 1].min(), mm[:, 1].max())
    print("BODY_OUTLINE_MM = [")
    for i in range(0, len(mm), 6):
        print("    " + " ".join(f"({x}, {y})," for x, y in mm[i:i + 6]))
    print("]")
    # pickguard: near-white pixels inside the body (strings, screws and pickups close up or fill)
    g = (photo[..., :3].min(axis=2) > 0.70) & rm.silhouette_mask(photo, thresh=0.10)
    g[:, 1010:] = False
    g = rm.fill_holes(rm._label_largest(rm.morph_open(rm.morph_close(g, 7), 5)))
    gc = rm.outline_from_mask(g, MPP, simplify_tol_mm=1.0, origin_px=ORIGIN, return_ctrl=True)[1]
    gm = np.round(gc * 1000, 1)
    print("GUARD_OUTLINE_MM = [")
    for i in range(0, len(gm), 6):
        print("    " + " ".join(f"({x}, {y})," for x, y in gm[i:i + 6]))
    print("]")


if __name__ == "__main__":
    main()
