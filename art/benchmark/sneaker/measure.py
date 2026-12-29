"""Silhouette IoU of the sneaker's side view against the traced reference outline.

blender -b --factory-startup --python measure.py -- <low|high> <outdir>
The photo is flipped (toe +X); the reference mask is the hand-traced `ref_outline.json` rasterized with
`ref_match.rasterize_outline` (the photo's dark-on-dark backdrop defeats `silhouette_mask`).
"""

from __future__ import annotations

import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import build as sb  # noqa: E402
import ref_match as rm  # noqa: E402


def measure(parts: list[bpy.types.Object], out: Path, tag: str) -> dict[str, float]:
    """Silhouette IoU of the parts against the traced side outline; also scores against the photo if present."""
    frame = rm.Frame(1920, 1080, sb.S * 1000, (1919 - sb.X_HEEL_PX + 0.5, sb.Y_FLOOR_PX), "side")
    ref = rm.rasterize_outline(sb.outline_world(), frame)
    mdl = rm.render_silhouette([o for o in parts if o.type == "MESH"], frame)
    res = rm.compare_masks(ref, mdl, frame.mm_per_px)
    photo = rm.load_image(out / "ref_flipped.png") if (out / "ref_flipped.png").exists() else None
    rm.write_diff_png(out / f"iou_{tag}.png", ref, mdl, photo)
    return res


def main() -> None:
    """Build the sneaker named by the first argument and print its measurements."""
    a = sys.argv[sys.argv.index("--") + 1 :]
    sb.clear()
    parts = sb.build(a[0])["parts"]
    res = measure(parts, Path(a[1]), a[0])
    for k, v in res.items():
        print(f"{k} = {v:.4f}")


main()
