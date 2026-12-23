# Self-check for refit_hair.py's fringe shortening helper (shorten_fringe).
"""Self-check for refit_hair.py's `fringe` option (shorten_fringe):

    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/test_refit_fringe.py

Bangs in front of the eyes that hang down to the nose end up above the eyes,
in order (no lock folds over another); hair above the start, hair behind the
eyes and side locks past the outer eye corners don't move.
"""

import importlib
import os
import sys
from types import SimpleNamespace

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
refit = importlib.import_module("refit_hair")

# eyes 3 cm either side of the middle, 1.55 m up, their front at y = -0.09
EYE_Z = 1.55
ctx = SimpleNamespace(JB={"lEye": np.array([0.03, -0.09, EYE_Z])})
TOP, CLEAR = 0.045, 0.016

# a bang straight down the middle, from above the start to the nose
z = np.linspace(EYE_Z + 0.06, EYE_Z - 0.05, 23)
bang = np.stack([np.zeros_like(z), np.full_like(z, -0.11), z], axis=1)
out = refit.shorten_fringe(ctx, bang, TOP)
assert out[:, 2].min() >= EYE_Z + CLEAR - 1e-9, "the bang still reaches the eyes"
assert np.all(np.diff(out[:, 2]) <= 1e-12), "the bang folded over itself"
above = z >= EYE_Z + TOP
assert np.allclose(out[above], bang[above]), "hair above the start moved"
assert np.allclose(out[:, :2], bang[:, :2]), "the bang moved sideways or back"

# behind the eyes (the side of the head), and a side lock past the corners
behind = bang + np.array([0.0, 0.05, 0.0])
side = bang + np.array([0.1, 0.0, 0.0])
assert np.allclose(refit.shorten_fringe(ctx, behind, TOP), behind), "hair behind the eyes moved"
assert np.allclose(refit.shorten_fringe(ctx, side, TOP), side), "a side lock moved"

print("refit fringe self-check passed")
