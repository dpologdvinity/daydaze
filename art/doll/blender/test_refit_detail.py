"""Self-check for uncapped near hair and explicit distant-build budgets.

    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/test_refit_detail.py

Near hair keeps every triangle unless HAIR_TRIS or HAIR_FULL ask for a budget
(decimation_ratio in refit_hair.py, TRI_BUDGET in pack_hair.py). The module
budgets are read from the environment at import, so the checks patch the
environment and reload the modules.
"""

import importlib
import os
import sys
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

with patch.dict(os.environ):
    os.environ.pop("HAIR_FULL", None)
    os.environ.pop("HAIR_TRIS", None)
    refit = importlib.import_module("refit_hair")
    importlib.reload(refit)
    pack = importlib.import_module("pack_hair")
    importlib.reload(pack)
    assert pack.TRI_BUDGET >= 1_730_000
    # A dense untextured sculpt and a textured card collection both retain
    # the whole source; FULL is also truly unlimited for explicit full rows.
    for options in ({}, {"textures": True}, {"tris": refit.FULL}):
        assert refit.decimation_ratio(1_730_000, options) == 1.0

    # An explicit budget remains usable to build the separate distant twin.
    os.environ["HAIR_FULL"] = "2000"
    os.environ["HAIR_TRIS"] = "1000"
    importlib.reload(refit)
    importlib.reload(pack)
    assert pack.TRI_BUDGET == 1000
    assert refit.decimation_ratio(10_000, {"textures": True}) == 0.2
    assert refit.decimation_ratio(10_000, {"tris": refit.FULL}) == 0.2
    assert refit.decimation_ratio(10_000, {}) == 0.1
    assert refit.decimation_ratio(500, {}) == 1.0

print("refit detail self-check passed")
