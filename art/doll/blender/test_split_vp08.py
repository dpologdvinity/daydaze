"""Self-check that VP08 extraction keeps authored corner normals and smoothing.

Checks split_vp08.subset only (the welding needs the downloaded scene).
Run with:
  blender --background --factory-startup --python-exit-code 1 \
    --python art/doll/blender/test_split_vp08.py
"""

import importlib
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
split_vp08 = importlib.import_module("split_vp08")

co = np.array([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], dtype=float)
loop_start = np.array([0], dtype=np.int64)
loop_vert = np.array([0, 1, 2, 3], dtype=np.int64)
uv = np.array([[0, 0], [1, 0], [1, 1], [0, 1]], dtype=float)
normal = np.tile(np.array([[0.0, 1.0, 0.0]]), (4, 1))
smooth = np.array([True])

ob = split_vp08.subset((co, loop_start, loop_vert, uv, normal, smooth), "authored", np.array([True]))
assert ob.data.polygons[0].use_smooth
actual = np.array([corner.vector[:] for corner in ob.data.corner_normals])
np.testing.assert_allclose(actual, normal, atol=1e-4)

bpy.data.objects.remove(ob)
print("split_vp08 self-check passed")
