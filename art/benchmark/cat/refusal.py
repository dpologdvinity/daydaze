"""Records the exact error optimize_to_budget gives for the rigged Sphynx (Blender 5.3, headless); run to reproduce gap 1."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402
import optimize_model  # noqa: E402

arm, meshes = common.load_skinned("/tmp/benchmark/cat/dl-sphynx", 0.65)
try:
    optimize_model.optimize_to_budget(meshes, budget="hero", out_dir="/tmp/benchmark/cat/refusal", name="x")
except ValueError as e:
    print("@@REFUSED", e)
