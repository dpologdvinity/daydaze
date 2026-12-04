"""Ship step for the hatchback: the whole chain is build.py --stage ship (normalize, optimize_to_budget
'large', export, qa_glb); this wrapper only forwards to it and prints the ledger text.

    nice -n 19 blender -b --factory-startup --python-exit-code 1 --python ship.py -- <src_dir> <out_dir>

Ledger text (do not paste anywhere: nothing ships) comes from
`bash scripts/with-env.sh python3 -I art/lib/blender/acquire.py row sketchfab:ef5e5226a47d4d248a5a76f26c6854a1 "<use>"`.
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.argv = [sys.argv[0], "--", "--stage", "ship", "--src", sys.argv[-2], "--out", sys.argv[-1]]
sys.path.insert(0, str(Path(__file__).resolve().parent))
import build  # noqa: E402,F401  (build.main() runs on import, as in the other benchmarks)
