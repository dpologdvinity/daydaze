"""Draw a labeled pixel grid (and optional polygon) on a photo crop so outline points can be read off.

blender -b --factory-startup --python grid.py -- <img> <out.png> <x0> <y0> <x1> <y1> [poly.json]
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
import appearance as ap  # noqa: E402
import ref_match as rm  # noqa: E402


def main() -> None:
    """Crop and zoom the photo (GRID_Z env, default 2x), draw the labeled grid and optional polygon, save the PNG."""
    a = sys.argv[sys.argv.index("--") + 1 :]
    img = rm.load_image(a[0])
    x0, y0, x1, y1 = (int(v) for v in a[2:6])
    crop = img[y0:y1, x0:x1].copy()
    z = int(os.environ.get("GRID_Z", "2"))
    crop = np.kron(crop, np.ones((z, z, 1), np.float32))
    for gx in range((x0 // 50 + 1) * 50, x1, 50):
        c = (gx - x0) * z
        crop[:, c] = (1, 0.2, 0.2) if gx % 100 == 0 else (0.2, 1, 0.2)
        if gx % 100 == 0:
            ap._text(crop, c + 2, 2, str(gx), 2, (1, 1, 0))
    for gy in range((y0 // 50 + 1) * 50, y1, 50):
        r = (gy - y0) * z
        crop[r, :] = (1, 0.2, 0.2) if gy % 100 == 0 else (0.2, 1, 0.2)
        if gy % 100 == 0:
            ap._text(crop, 2, r + 2, str(gy), 2, (1, 1, 0))
    if len(a) > 6:
        pts = json.loads(Path(a[6]).read_text())
        for i in range(len(pts)):
            p, q = pts[i], pts[(i + 1) % len(pts)]
            for t in np.linspace(0, 1, 200):
                c = int(((p[0] + (q[0] - p[0]) * t) - x0) * z)
                r = int(((p[1] + (q[1] - p[1]) * t) - y0) * z)
                if 0 <= r < crop.shape[0] - 1 and 0 <= c < crop.shape[1] - 1:
                    crop[r : r + 2, c : c + 2] = (0, 1, 1)
    rm.save_image(a[1], crop)


main()
