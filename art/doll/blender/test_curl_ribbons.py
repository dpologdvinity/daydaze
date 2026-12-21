"""Self-check for curl_ribbons.py:

    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/test_curl_ribbons.py

A triangulated spiral ribbon of 24 rungs, cut in two the way the afro's
exporter cut its strips (the cut rung doubled), plus a stray triangle: the
build rejoins the ribbon, keeps every other rung (13 rungs, 12 quads), keeps
every face (a lone ribbon is seen from everywhere), lays u across the ribbon
and v along it, and keeps the stray triangle.
"""

import importlib
import math
import os
import sys
from types import SimpleNamespace

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
curls = importlib.import_module("curl_ribbons")

RUNGS = 24
verts, faces = [], []
for half in (range(0, 13), range(12, RUNGS)):
    base = len(verts)
    for k in half:
        a = k * 0.5
        r = 0.02
        c = (r * math.cos(a), r * math.sin(a), -0.004 * k)
        verts += [c, (c[0] * 1.3, c[1] * 1.3, c[2])]
    for j in range(len(half) - 1):
        i = base + 2 * j
        # each quad split along its long diagonal, as the source's are
        faces += [(i, i + 2, i + 3), (i, i + 3, i + 1)]
stray = len(verts)
verts += [(0.5, 0, 0), (0.51, 0, 0), (0.5, 0, 0.01)]
faces.append((stray, stray + 1, stray + 2))

me = bpy.data.meshes.new("curl")
me.from_pydata(verts, [], faces)
ob = bpy.data.objects.new("curl", me)
bpy.context.scene.collection.objects.link(ob)
# a body far off, out of every ray's way
ctx = SimpleNamespace(PB=np.array([(9, 9, 9), (9.1, 9, 9), (9, 9.1, 9)]), FACES={"body": [(0, 1, 2)]})
curls.build(ctx, ob, rays=24, seen=1)

polys = list(me.polygons)
quads = [p for p in polys if len(p.vertices) == 4]
tris = [p for p in polys if len(p.vertices) == 3]
assert len(quads) == 12, f"{len(quads)} quads, expected 12"
assert len(tris) == 1, f"{len(tris)} stray triangles, expected 1"
uv = me.uv_layers["UVMap"].data
us = sorted({round(uv[li].uv[0], 4) for p in quads for li in p.loop_indices})
assert us == [0.0, 1.0], us
vs = sorted({round(uv[li].uv[1], 4) for p in quads for li in p.loop_indices})
assert len(vs) == 13 and abs(vs[-1] - 1.0) < 1e-4 and abs(vs[0] - 0.2) < 1e-4, vs
print("curl_ribbons: ok")
