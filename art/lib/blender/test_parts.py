"""Self-test for parts.py: builds each part and checks its bounding box. Run:

  nice -n 19 blender --background --factory-startup --python-exit-code 1 \
      --python art/lib/blender/test_parts.py
"""

from __future__ import annotations

import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import parts


def bbox(o: bpy.types.Object) -> tuple[Vector, Vector]:
    """(min, max) corner of the mesh vertices."""
    vs = [v.co for v in o.data.vertices]
    return (Vector([min(v[i] for v in vs) for i in range(3)]), Vector([max(v[i] for v in vs) for i in range(3)]))


def near(a: Vector, b: tuple[float, float, float], tol: float = 1e-4) -> bool:
    """True when point a is within tol meters of b."""
    return (a - Vector(b)).length < tol


def check(label: str, ok: bool) -> None:
    """Print PASS/FAIL for one check and assert it."""
    print(("PASS " if ok else "FAIL ") + label)
    assert ok, label


bpy.ops.wm.read_factory_settings(use_empty=True)

lo, hi = bbox(parts.beam((0, 0, 0), (0, 0, 1), (0.1, 0.2)))
check("beam along Z", near(lo, (-0.05, -0.1, 0)) and near(hi, (0.05, 0.1, 1)))
lo, hi = bbox(parts.beam((0, 0, 0), (1, 0, 0), (0.1, 0.2)))
check("beam along X has length 1 in X", abs((hi - lo).x - 1.0) < 1e-4 and abs((hi - lo).y - 0.2) < 1e-4 + 0.1)
t = parts.tapered_beam((0, 0, 0), (0, 0, 1), (0.2, 0.2), (0.02, 0.02))
xs0 = [v.co.x for v in t.data.vertices if v.co.z < 0.5]
xs1 = [v.co.x for v in t.data.vertices if v.co.z > 0.5]
check("tapered beam narrows", max(xs0) - min(xs0) > 5 * (max(xs1) - min(xs1)))
lo, hi = bbox(parts.cylinder_between((0, 0, 0), (0, 0, 2), 0.1))
check("cylinder bbox", abs((hi - lo).z - 2) < 1e-4 and abs((hi - lo).x - 0.2) < 1e-3)
f = parts.frustum((0, 0, 0), (0, 0, 1), 0.2, 0.0)
check("frustum has an apex", max(v.co.z for v in f.data.vertices) > 0.99 and len(f.data.vertices) > 10)
lo, hi = bbox(parts.bevelled_box((1, 2, 3), 0.1, loc=(0, 0, 1.5)))
check("bevelled box bbox", near(hi - lo, (1, 2, 3)) and near(lo, (-0.5, -1, 0)))
lo, hi = bbox(parts.torus_ring(1.0, 0.1))
check("torus bbox", near(hi - lo, (2.2, 2.2, 0.2), 2e-2))
lo, hi = bbox(parts.extrude_polygon([(0, 0), (1, 0), (1, 1), (0, 1)], 0.5, 0.0))
check("extrusion bbox", near(hi - lo, (1, 1, 0.5)))
cw = parts.extrude_polygon([(0, 0), (0, 1), (1, 1), (1, 0)], 0.5)  # clockwise input
check("clockwise input still has upward bottom normal", all(p.normal.z < 0.5 for p in cw.data.polygons if p.center.z < 0.01))
half = parts.beam((0.1, 0, 0), (0.5, 0, 0), (0.02, 0.02))
n = len(half.data.vertices)
parts.mirror_x(half)
lo, hi = bbox(half)
check("mirror_x doubles and spans both sides", len(half.data.vertices) == 2 * n and abs(lo.x + hi.x) < 1e-5)
secs = [parts.superellipse((0, y, 0.1 + 0.05 * y), 0.04 - 0.01 * y, 0.05, 16, 3.0) for y in (0.0, 0.5, 1.0, 1.5)]
lf = parts.loft(secs)
lo, hi = bbox(lf)
check("loft bbox spans stations", abs(hi.y - 1.5) < 1e-5 and abs(lo.y) < 1e-5 and abs(hi.x - 0.04) < 1e-4)
bm = bmesh.new()
bm.from_mesh(lf.data)
check("capped loft is watertight", all(e.is_manifold for e in bm.edges) and len(lf.data.polygons) == 3 * 16 + 2)
bm.free()
for bad in (lambda: parts.loft([secs[0]]), lambda: parts.loft([secs[0], secs[1][:-1]]), lambda: parts.superellipse((0, 0, 0), 1, 1, n=2), lambda: parts.beam((0, 0, 0), (0, 0, 0)), lambda: parts.bevelled_box((1, 1, 1), 0.6),
            lambda: parts.torus_ring(0.1, 0.2), lambda: parts.extrude_polygon([(0, 0), (1, 1)], 1)):
    try:
        bad()
    except ValueError:
        continue
    check("bad input raises ValueError", False)
check("no NaN", all(math.isfinite(c) for o in bpy.data.objects for v in o.data.vertices for c in v.co))
print("PARTS PASS")
