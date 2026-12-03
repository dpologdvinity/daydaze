"""Cut one mug's silhouette out of the multi-mug reference photo (reads pixels only).

Usage: blender -b --factory-startup --python art/benchmark/mug/prep_ref.py -- in.jpg out.png x0 y0 x1 y1 base_row thresh [body_cols]
The photo's background is a vertical gradient and the white glaze is close to it in places, so the
background is modeled per row (mean of the crop's left and right edge columns) before thresholding.
The result is a white-on-black PNG that ref_check treats as a plain-backdrop photo. Rows below
`base_row` (the floor reflection) are cleared. Holes are filled only left of `body_cols` so the handle window stays open (ref_match.fill_holes would close it). Crop first: ref_check's --keep runs after its largest-blob step.
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
import ref_match as rm  # noqa: E402

src, dst, *rest = sys.argv[sys.argv.index("--") + 1 :]
x0, y0, x1, y1, base_row = (int(v) for v in rest[:5])
thresh = float(rest[5])
img = rm.load_image(src)[y0:y1, x0:x1]
bg = (img[:, :6].mean(axis=1) + img[:, -6:].mean(axis=1))[:, None, :] / 2
m = img.min(axis=2) > thresh if len(rest) > 7 and rest[7] == "bright" else np.abs(img - bg).max(axis=2) > thresh  # bright: white object on a dark backdrop
m = rm.morph_close(m, 2)
body_cols = int(rest[6]) if len(rest) > 6 else m.shape[1]
m[base_row - y0 :] = True  # seal the bottom so holes touching the floor row still count as enclosed
filled = rm.fill_holes(m)
m[:, :body_cols] = filled[:, :body_cols]
m[base_row - y0 :] = False
rm.save_image(str(Path(dst).with_name("photo.png")), img)  # color crop for appearance.py
rm.save_image(dst, np.repeat(m[..., None].astype(np.float32), 3, axis=2))
