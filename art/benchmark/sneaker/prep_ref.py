"""Flip the side-profile reference so the toe points to +X and extract its silhouette mask.

Run in headless Blender: blender -b --factory-startup --python prep_ref.py -- <ref.jpg> <outdir> [thresh]
Reference: Wikimedia Commons "Altra trail running shoe, Lone Peak, side view.jpg"
(CC BY-SA 4.0). Used for measurement only; never committed or copied (logos ignored).
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
import ref_match as rm  # noqa: E402


def main() -> None:
    """Flip the photo toe-to-+X, save it and its silhouette mask, and print the mask's bounding box."""
    args = sys.argv[sys.argv.index("--") + 1 :]
    src, out = Path(args[0]), Path(args[1])
    thresh = float(args[2]) if len(args) > 2 else None
    rgb = rm.load_image(src)[:, ::-1].copy()  # toe to +X
    rm.save_image(out / "ref_flipped.png", rgb)
    mask = rm.silhouette_mask(rgb, thresh=thresh, close_px=4)
    rm.save_image(out / "ref_mask.png", np.repeat(mask[..., None].astype(np.float32), 3, axis=2))
    cols = np.where(mask.any(axis=0))[0]
    rows = np.where(mask.any(axis=1))[0]
    print("bbox cols", cols.min(), cols.max(), "rows", rows.min(), rows.max(), "area", int(mask.sum()))


main()
