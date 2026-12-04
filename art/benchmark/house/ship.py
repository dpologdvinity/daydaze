"""Ship step for the house: build.py --stage ship (normalize 10 m wide, add window glass, planar dissolve,
optimize_to_budget 'large', export, qa_glb); this wrapper only forwards to it.

    nice -n 19 blender -b --factory-startup --python-exit-code 1 --python ship.py -- <scene.gltf> <out_dir>

Ledger text (do not paste anywhere: nothing ships) comes from
`bash scripts/with-env.sh python3 -I art/lib/blender/acquire.py row sketchfab:a675eab5c9514b758213fea4de1f11a7 "<use>"`.
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.argv = [sys.argv[0], "--", "--stage", "ship", "--method", "collapse", "--planar", "6", "--src", sys.argv[-2], "--out", sys.argv[-1]]
sys.path.insert(0, str(Path(__file__).resolve().parent))
import build  # noqa: E402,F401  (build.main() runs on import, as in the other benchmarks)
