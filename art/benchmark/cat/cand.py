"""Candidate comparison render: normalize each downloaded cat and render the same three views (Blender 5.3).

Usage: blender -b --factory-startup --python art/benchmark/cat/cand.py -- <name> <dir> <static|skinned> <length_m> <out dir> [long_axis]
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402
import kitbash  # noqa: E402

name, src, kind, length, out = sys.argv[sys.argv.index("--") + 1 :][:5]
rest = sys.argv[sys.argv.index("--") + 6 :]
out_dir = Path(out)
out_dir.mkdir(parents=True, exist_ok=True)
if kind == "skinned":
    arm, meshes = common.load_skinned(src, float(length))
    objs = meshes
else:
    objs = common.load_static(src, float(length), rest[0] if rest else "Y")
print("@@REPORT", name, json.dumps(kitbash.report(objs), default=str))
common.render_views(objs, name, out_dir)
