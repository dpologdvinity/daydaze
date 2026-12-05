"""Explore step: import a downloaded lamp, print per-part stats, render a preview.

    blender -b --factory-startup --python explore.py -- <gltf> <out_png>
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "art/lib/blender"))
import kitbash  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
kitbash.clean_scene()
objs = kitbash.import_asset(argv[0])
for o in objs:
    if o.type == "MESH":
        lo, hi = kitbash.world_bbox([o])
        print("PART", o.name, len(o.data.polygons), "tris~", sum(len(p.vertices) - 2 for p in o.data.polygons),
              [round(v, 3) for v in lo], [round(v, 3) for v in hi], [m.name for m in o.data.materials])
kitbash.normalize(objs, target_height_m=0.5, long_axis="any")
print("REPORT", kitbash.report(objs))
kitbash.render_preview(argv[1], objs, 640, 480)
