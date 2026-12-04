"""Diagnosis: weight sums and rest-pose displacement of the reimported skinned GLB body (Blender 5.3, headless).

Usage: blender -b --factory-startup --python art/benchmark/cat/diag2.py -- <glb>
"""

from __future__ import annotations

import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402,F401  (puts art/lib/blender on sys.path)
import kitbash  # noqa: E402

kitbash.clean_scene()
bpy.ops.import_scene.gltf(filepath=sys.argv[sys.argv.index("--") + 1])
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
body = next(o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("cat_body"))
sums = np.array([sum(g.weight for g in v.groups) for v in body.data.vertices])
print("@@W sum min/mean/max", sums.min(), sums.mean(), sums.max(), "zero-weight verts", int((sums < 1e-6).sum()), "of", len(sums))
print("@@W influences per vert max", max(len(v.groups) for v in body.data.vertices))
for mode in ("REST", "POSE"):
    arm.data.pose_position = mode
    arm.animation_data_create()
    arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.location, pb.rotation_quaternion, pb.scale = (0, 0, 0), (1, 0, 0, 0), (1, 1, 1)
    bpy.context.view_layer.update()
    ev = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
    a = np.array([tuple(body.data.vertices[i].co) for i in range(len(body.data.vertices))])
    b = np.array([tuple(v.co) for v in ev.data.vertices])
    d = np.linalg.norm(a - b, axis=1)
    print("@@W", mode, "max/mean displacement vs mesh data (m):", d.max(), d.mean(), "verts moved >5mm:", int((d > 0.005).sum()))
print("@@W body scale", tuple(body.scale), "arm scale", tuple(arm.scale), "mods", [m.type for m in body.modifiers])
