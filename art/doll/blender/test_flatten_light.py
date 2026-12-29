"""Self-check for proxies.flatten_light: broad painted light is levelled.

    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/test_flatten_light.py

A strand texture under a broad highlight band (rows 20-40) and a dark patch
must come out with the band and patch gone, the mean kept, and the
strand-to-strand detail inside a row kept. Run in Blender only because
proxies.py imports bpy at the top.
"""

import importlib
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
proxies = importlib.import_module("proxies")

# synthetic texture: random strands under a bright band and a dark patch
rng = np.random.default_rng(1156)
strands = 0.5 + 0.2 * rng.random((128, 128))
light = np.ones((128, 128))
light[20:40] = 3.0  # a painted highlight band
light[80:100, 30:60] = 0.2  # a shadow patch
lum = strands * light

out = proxies.flatten_light(lum, 4)
assert abs(out.mean() - lum.mean()) < 1e-6, "mean drifted"
band, patch, rest = out[25:35].mean(), out[85:95, 40:50].mean(), out[50:70].mean()
assert abs(band / rest - 1) < 0.05 and abs(patch / rest - 1) < 0.05, (band, patch, rest)
assert np.corrcoef(out[60], strands[60])[0, 1] > 0.8, "strand detail lost"
capped = proxies.flatten_light(lum, 4, spread=0.05)
assert np.log(capped).std() < np.log(out).std(), "spread did not cap"
print("flatten_light ok")
