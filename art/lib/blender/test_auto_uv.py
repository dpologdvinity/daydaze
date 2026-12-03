"""Self-test for bake_pipeline.auto_uv and smooth_by_angle. Run:

  nice -n 19 blender --background --factory-startup --python-exit-code 1 \
      --python art/lib/blender/test_auto_uv.py
"""

from __future__ import annotations

import os
import sys

import bmesh
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bake_pipeline import auto_uv, smooth_by_angle  # noqa: E402

bpy.ops.wm.read_factory_settings(use_empty=True)
mesh = bpy.data.meshes.new("box")
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1.0)
bm.to_mesh(mesh)
bm.free()
obj = bpy.data.objects.new("box", mesh)
bpy.context.scene.collection.objects.link(obj)
assert not mesh.uv_layers, "fixture should start without UVs"

auto_uv(obj)
assert len(mesh.uv_layers) == 1, "auto_uv made no UV layer"
assert obj.mode == "OBJECT", obj.mode
uvs = [tuple(d.uv) for d in mesh.uv_layers[0].data]
assert all(-1e-4 <= c <= 1 + 1e-4 for uv in uvs for c in uv), "UVs outside 0..1"
assert len({(round(u, 4), round(v, 4)) for u, v in uvs}) > 8, "UVs collapsed"

smooth_by_angle(obj, 0.5236)  # cube edges are 90 deg: all must stay sharp
assert all(p.use_smooth for p in mesh.polygons)
assert all(e.use_edge_sharp for e in mesh.edges), "cube edges should be sharp"
smooth_by_angle(obj, 2.0)  # above 90 deg: nothing sharp
assert not any(e.use_edge_sharp for e in mesh.edges), "edges should be smooth under a wide limit"
print("AUTO_UV PASS")
