"""Self-test for optimize_model. Run:

  nice -n 19 timeout 900 blender --background --factory-startup --python-exit-code 1 \
      --python art/lib/blender/test_optimize_model.py -- /tmp/optimize/selftest

Builds a ~40k-triangle bumpy mesh with 3 materials, optimizes it to the hero
budget and asserts: <= 8k tris, <= 4 materials, 1k maps, qa_glb passes, the
baked normal map is not flat and silhouette IoU >= 0.97. Also checks the error
paths: skinned mesh refused, empty selection refused, bad budget refused, and
that a mirrored (negative-scale) copy of the model still optimizes.
"""

from __future__ import annotations

import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from optimize_model import optimize_to_budget  # noqa: E402

out_dir = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/optimize/selftest"
os.makedirs(out_dir, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


def make_high() -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=200, ring_count=100, radius=0.5)
    ob = bpy.context.active_object
    ob.name = "bumpy"
    ob.scale = (1.0, 0.6, 0.8)  # non-uniform on purpose
    tex = bpy.data.textures.new("bumps", "CLOUDS")
    tex.noise_scale = 0.2
    d = ob.modifiers.new("disp", "DISPLACE")
    d.texture, d.strength, d.mid_level = tex, 0.04, 0.5
    bpy.ops.object.modifier_apply(modifier="disp")
    bpy.ops.object.shade_smooth()
    for i, (col, metal) in enumerate([((0.8, 0.1, 0.1, 1), 0.0), ((0.1, 0.6, 0.2, 1), 0.9), ((0.9, 0.8, 0.2, 1), 0.0)]):
        m = bpy.data.materials.new(f"mat{i}")
        m.use_nodes = True
        p = m.node_tree.nodes["Principled BSDF"]
        p.inputs["Base Color"].default_value = col
        p.inputs["Metallic"].default_value = metal
        ob.data.materials.append(m)
    for poly in ob.data.polygons:  # three horizontal bands
        z = poly.center.z
        poly.material_index = 0 if z < -0.15 else 1 if z < 0.15 else 2
    return ob


high = make_high()
tris = sum(len(p.vertices) - 2 for p in high.data.polygons)
assert 35_000 <= tris <= 45_000, tris

res = optimize_to_budget([high], budget="hero", out_dir=out_dir, name="selftest")
print("RESULT", {k: res[k] for k in ("plan", "pass", "after", "silhouette_iou", "bake_seconds", "appearance_delta")})
assert res["pass"], res["qa"]["failures"]
assert res["after"]["tris"] <= 8000 and res["after"]["materials"] <= 4, res["after"]
assert all(t.endswith(("1024x1024", "512x512")) for t in res["after"]["textures"]), res["after"]["textures"]
assert res["bake_stats"]["normal_std"] > 0.01, res["bake_stats"]
assert res["silhouette_iou"] >= 0.97, res["silhouette_iou"]
assert (tris, 3) == (res["before"]["tris"], res["before"]["materials"]), res["before"]  # source untouched
assert high.name in bpy.data.objects and abs(high.scale.y - 0.6) < 1e-5

# Mirrored copy: negative scale must not leave inverted faces (qa would catch NaN/degenerate, IoU catches holes).
mir = high.copy()
mir.data = high.data.copy()
mir.scale = (-1.0, 0.6, 0.8)
mir.location.x = 3.0
bpy.context.scene.collection.objects.link(mir)
res2 = optimize_to_budget([mir], budget="small", out_dir=out_dir, name="selftest_mirror", atlas=512)
assert res2["pass"] and res2["after"]["tris"] <= 2000 and res2["silhouette_iou"] >= 0.95, res2

# Error paths.
for bad, msg in ((lambda: optimize_to_budget([], out_dir=out_dir, name="x"), "nothing to optimize"),
                 (lambda: optimize_to_budget([high], budget="huge", out_dir=out_dir, name="x"), "budget"),
                 (lambda: optimize_to_budget([high], atlas=1000, out_dir=out_dir, name="x"), "power of two")):
    try:
        bad()
    except ValueError as e:
        assert msg in str(e), e
    else:
        raise AssertionError(f"expected ValueError containing {msg!r}")

arm_data = bpy.data.armatures.new("arm")
arm = bpy.data.objects.new("arm", arm_data)
bpy.context.scene.collection.objects.link(arm)
skinned = high.copy()
skinned.data = high.data.copy()
bpy.context.scene.collection.objects.link(skinned)
skinned.modifiers.new("Armature", "ARMATURE").object = arm
try:
    optimize_to_budget([skinned], out_dir=out_dir, name="x")
except ValueError as e:
    assert "skinned" in str(e) and "out of scope" in str(e), e
else:
    raise AssertionError("skinned mesh must be refused")

assert np.isfinite(res["silhouette_iou"])
print("OPTIMIZE SELFTEST PASS")
