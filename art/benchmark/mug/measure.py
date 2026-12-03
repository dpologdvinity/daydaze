"""Silhouette IoU of the mug against the prepped side-view mask WITHOUT hole filling.

ref_check.py runs ref_match.silhouette_mask, whose fill_holes step closes the handle window of a mug,
so it scores a correct handle as missing. This script feeds the prepped mask straight to
ref_match.compare_masks. Usage:
  blender -b --factory-startup --python art/benchmark/mug/measure.py -- mask.png out_dir
Scale: body diameter 80 mm spans crop pixels 23..213 (see prep_ref.py crop origin 55,295); base center = (118, 232).
"""

from __future__ import annotations

import math
import runpy
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "lib" / "blender"))
import bpy  # noqa: E402
import ref_match as rm  # noqa: E402

mask_png, out_dir = sys.argv[sys.argv.index("--") + 1 :][:2]
mpp = 80.0 / (213 - 23)
ref = rm.load_image(mask_png)[..., 0] > 0.5
ref[205:, 216:] = False  # floor shadow strip under the handle
ref[:, 292:] = False  # stray pixels right of the handle
before = set(bpy.data.objects.keys())
ns = runpy.run_path(str(HERE / "build.py"), run_name="ref_model")
ns["build_for_ref"]()
objs = [o for o in bpy.data.objects if o.type == "MESH" and o.name not in before]
tilt = float(sys.argv[sys.argv.index("--tilt") + 1]) if "--tilt" in sys.argv else 0.0
for o in objs:  # the photo camera looks down a few degrees: tilt the model toward it about the base center
    o.rotation_euler = (math.radians(tilt), 0.0, 0.0)
bpy.context.view_layer.update()
frame = rm.Frame(ref.shape[1], ref.shape[0], mpp, (117.5, 232.0), "side")
mdl = rm.render_silhouette(objs, frame)
met = rm.compare_masks(ref, mdl, mpp)
Path(out_dir).mkdir(parents=True, exist_ok=True)
rm.write_diff_png(str(Path(out_dir) / "measure_side.png"), ref, mdl, np.repeat(ref[..., None].astype(np.float32), 3, axis=2))
for k in ("iou", "hd95_mm", "mean_edge_mm", "bbox_width_mm", "bbox_height_mm"):
    print(f"{k} = {met[k]:.4f}")
if "--rows" in sys.argv:  # per-row edge dump for hand-fitting: left edge, and runs per row
    for r in range(20, 235, 10):
        def runs(mk: np.ndarray) -> list[int]:
            return (np.flatnonzero(np.diff(mk[r].astype(int))) + 1).tolist()
        print("ROW", r, "z_mm", round((232 - r) * mpp, 1), "ref", runs(ref), "mdl", runs(mdl))
