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
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from optimize_model import _clean, optimize_to_budget  # noqa: E402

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

# Alpha-cut card + glass tumbler: kept as their own materials, never baked.
def _mat(name: str, **sockets: float) -> bpy.types.Material:
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    for k, v in sockets.items():
        m.node_tree.nodes["Principled BSDF"].inputs[k.replace("_", " ")].default_value = v
    return m


bpy.ops.mesh.primitive_plane_add(size=0.4, location=(6, 0, 0.2))
leaf = bpy.context.active_object
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.subdivide(number_cuts=6)
bpy.ops.object.mode_set(mode="OBJECT")
lm = _mat("leaf")
nt = lm.node_tree
img = bpy.data.images.new("leaf_a", 64, 64, alpha=True)
px = np.ones((64, 64, 4), dtype=np.float32)
px[:, :32, 3] = 0.0  # left half transparent
img.pixels.foreach_set(px.ravel())
tn = nt.nodes.new("ShaderNodeTexImage")
tn.image = img
nt.links.new(tn.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])
nt.links.new(tn.outputs["Alpha"], nt.nodes["Principled BSDF"].inputs["Alpha"])
leaf.data.materials.append(lm)
bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.05, depth=0.12, location=(7, 0, 0.06))
glass = bpy.context.active_object
glass.data.materials.append(_mat("glass", Transmission_Weight=1.0, Roughness=0.05))
bpy.ops.mesh.primitive_cube_add(size=0.1, location=(8, 0, 0.05))  # opaque body so a bake runs
body = bpy.context.active_object
body.data.materials.append(_mat("body"))
res3 = optimize_to_budget([leaf, glass, body], budget="hero", out_dir=out_dir, name="selftest_kept")
assert res3["pass"] and res3["after"]["materials"] == 3, res3["qa"]
import json  # noqa: E402
import subprocess  # noqa: E402

doc = subprocess.run(["node", "-e", "const b=require('fs').readFileSync(process.argv[1]);console.log(b.subarray(20,20+b.readUInt32LE(12)).toString())", res3["glb"]],
                     capture_output=True, text=True, check=True).stdout
# optimized GLB is meshopt-compressed but its JSON still lists materials
mats = {m["name"]: m for m in json.loads(doc)["materials"]}
leaf_m = next(m for n, m in mats.items() if "leaf" in n)
glass_m = next(m for n, m in mats.items() if "glass" in n)
assert leaf_m.get("alphaMode") == "MASK", leaf_m
assert "KHR_materials_transmission" in glass_m.get("extensions", {}) or glass_m.get("alphaMode") == "BLEND", glass_m

# Regression: a sliver (vertex 2e-6 m from a neighbor) collapses to a degenerate triangle once meshopt
# quantizes positions to 14 bits; _clean must remove it.
import bmesh  # noqa: E402

bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=0.5, location=(0, 5, 0))
sl = bpy.context.active_object
bm = bmesh.new()
bm.from_mesh(sl.data)
bm.verts.ensure_lookup_table()
v0, v1 = bm.verts[0], bm.verts[1]
vn = bm.verts.new(v0.co + Vector((0, 0, 2e-6)))
bm.faces.new((v0, v1, vn))
bm.to_mesh(sl.data)
bm.free()
sl.data.update()


def collapsed(ob: bpy.types.Object) -> int:
    co = np.array([tuple(v.co) for v in ob.data.vertices])
    q = np.round((co - co.min(0)) / (np.ptp(co, axis=0).max() / 16383)).astype(int)
    return sum(len({tuple(q[i]) for i in p.vertices}) < 3 for p in ob.data.polygons)


assert collapsed(sl) >= 1
_clean(sl)
assert collapsed(sl) == 0, collapsed(sl)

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
