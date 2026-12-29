"""Self-check for proxies.flatten_rows: a painted highlight band is levelled.

    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/test_flatten_rows.py

A hair texture with one light stripe (rows 20-30) and ragged, mostly empty
tips (rows 50+) must come out with every covered row at the same average, the
overall brightness unchanged, and the strand-to-strand detail inside a row kept.
(Run in Blender only because proxies.py imports bpy at the top.)
"""

import importlib
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
proxies = importlib.import_module("proxies")

ROWS, COLS = 64, 32
rng = np.random.default_rng(371)
lum = 0.4 + 0.1 * rng.random((ROWS, COLS))
lum[20:30] += 0.3  # the painted highlight band
solid = np.ones((ROWS, COLS), bool)
solid[50:, 4:] = False  # tips: nearly all cut out

out = proxies.flatten_rows(lum, solid)
means = (out * solid).sum(1) / solid.sum(1)
assert np.allclose(means[:50], means[0], atol=1e-6), "covered rows differ after flattening"
assert abs(out[solid].mean() - lum[solid].mean()) < 0.02, "overall brightness drifted"
assert np.corrcoef(out[0], lum[0])[0, 1] > 0.99, "strand detail inside a row was lost"
assert np.isfinite(out).all()
print("flatten_rows ok")
