"""Blender self-test for bake_pipeline/export_pipeline edge cases. Run:

  nice -n 19 blender --background --factory-startup --python-exit-code 1 \
      --python art/lib/blender/test_bake_fixes.py
"""

from __future__ import annotations

import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from bake_pipeline import _do_bake, _emission_override, bake_high_to_low, ray_miss_fraction
from export_pipeline import opt_path

bpy.ops.wm.read_factory_settings(use_empty=True)


def make_obj(name: str):
    """A cube with its own node-tree material; returns (object, node tree)."""
    bpy.ops.mesh.primitive_cube_add()
    ob = bpy.context.active_object
    ob.name = name
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    ob.data.materials.append(mat)
    return ob, mat.node_tree


# 1. linked Emission Strength must not bake black.
hi, nt = make_obj("hi")
bsdf = nt.nodes["Principled BSDF"]
bsdf.inputs["Emission Color"].default_value = (1, 0.5, 0.2, 1)
val = nt.nodes.new("ShaderNodeValue")
nt.links.new(val.outputs[0], bsdf.inputs["Emission Strength"])
with _emission_override([hi], "Emission Color"):
    em = next(n for n in nt.nodes if n.type == "EMISSION")
    assert em.inputs["Strength"].default_value == 1.0, em.inputs["Strength"].default_value
assert not any(n.type == "EMISSION" for n in nt.nodes), "emission node not removed"

# 2. a failing bake removes the temp image node.
lo, lnt = make_obj("lo")
img = bpy.data.images.new("t", 8, 8)
before = len(lnt.nodes)
try:
    _do_bake(bpy.context.scene, lo, [hi], lnt, img, "NOT_A_BAKE_TYPE", extrusion=0.01, max_ray=0.1, margin=2)
    raise SystemExit("expected the bake to fail")
except TypeError as e:  # raised by bpy.ops.object.bake for the bad enum, i.e. AFTER the temp node was added
    assert "bake" in str(e).lower() or "NOT_A_BAKE_TYPE" in str(e), f"failed at the wrong point: {e}"
except RuntimeError as e:
    assert "bake" in str(e).lower(), f"failed at the wrong point: {e}"
assert len(lnt.nodes) == before, "temp image node leaked"

# 3. optimized name for non-.glb suffixes.
assert opt_path("/x/a.glb") == "/x/a.opt.glb"
assert opt_path("/x/a.gltf") == "/x/a.opt.glb"
assert opt_path("/x/a") == "/x/a.opt.glb"

# 4. ray-miss guard: a low plane under a high that bends away misses; a matched pair does not.
def plane(name: str, size: float, subdiv: int, z_fn=None):
    """A subdivided grid in the XY plane whose vertex heights come from z_fn(x) (flat when None)."""
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=subdiv, y_subdivisions=subdiv, size=size)
    ob = bpy.context.active_object
    ob.name = name
    for v in ob.data.vertices:
        v.co.z = z_fn(v.co.x) if z_fn else 0.0
    return ob


flat_lo = plane("flat_lo", 1.0, 2)
flat_hi = plane("flat_hi", 1.0, 8, lambda x: 0.001)
bent_hi = plane("bent_hi", 1.0, 8, lambda x: 0.0 if x < 0 else 0.3 * x)  # waterfall: bends 0.15 m away
assert ray_miss_fraction([flat_hi], flat_lo, 0.01, 0.03) == 0.0
miss = ray_miss_fraction([bent_hi], flat_lo, 0.01, 0.03)
assert 0.3 < miss < 0.7, miss
# 5. no faces -> clear ValueError; warn_ray_miss switch (64 px normal bake, quick).
empty = bpy.data.objects.new("empty_low", bpy.data.meshes.new("empty_low"))
bpy.context.scene.collection.objects.link(empty)
try:
    ray_miss_fraction([flat_hi], empty, 0.01, 0.03)
    raise SystemExit("expected ValueError for a low mesh without faces")
except ValueError as e:
    assert "no faces" in str(e), e
m = bpy.data.materials.new("hi_mat")
m.use_nodes = True
flat_hi.data.materials.append(m)
import tempfile
with tempfile.TemporaryDirectory() as out:
    r_on = bake_high_to_low([flat_hi], flat_lo, 64, out, maps=("normal",), name="on")
    r_off = bake_high_to_low([flat_hi], flat_lo, 64, out, maps=("normal",), name="off", warn_ray_miss=False)
assert r_on["stats"]["ray_miss_fraction"] == 0.0 and "ray_miss_fraction" not in r_off["stats"], (r_on["stats"], r_off["stats"])
# 6. alpha="MASK" bakes the high material's texture alpha into the base map (it used to write A = 1 everywhere).
import numpy as np
import tempfile as _tf

bpy.ops.mesh.primitive_plane_add(size=1.0, location=(5, 0, 0.001))  # leaf card: left half transparent, right half opaque
leaf_hi = bpy.context.active_object
bpy.ops.mesh.primitive_plane_add(size=1.0, location=(5, 0, 0))
leaf_lo = bpy.context.active_object
timg = bpy.data.images.new("leaf_tex", 8, 8, alpha=True)
tpx = np.zeros((8, 8, 4), dtype=np.float32)
tpx[:, 4:] = (0.1, 0.8, 0.1, 1.0)  # right half green + opaque
tpx[:, :4] = (0.8, 0.1, 0.1, 0.0)  # left half red + transparent
timg.pixels.foreach_set(tpx.ravel())
lm = bpy.data.materials.new("leaf_hi")
lm.use_nodes = True
tn = lm.node_tree.nodes.new("ShaderNodeTexImage")
tn.image, tn.interpolation = timg, "Closest"
lm.node_tree.links.new(tn.outputs["Color"], lm.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
lm.node_tree.links.new(tn.outputs["Alpha"], lm.node_tree.nodes["Principled BSDF"].inputs["Alpha"])
leaf_hi.data.materials.append(lm)
with _tf.TemporaryDirectory() as out:
    r = bake_high_to_low([leaf_hi], leaf_lo, 64, out, maps=("base",), name="leaf", alpha="MASK", warn_ray_miss=False)
    img = bpy.data.images.load(r["paths"]["base"])
    a = np.array(img.pixels[:]).reshape(64, 64, 4)[..., 3]
    r_opaque = bake_high_to_low([leaf_hi], leaf_lo, 64, out, maps=("base",), name="leaf_op", warn_ray_miss=False)
    a_op = np.array(bpy.data.images.load(r_opaque["paths"]["base"]).pixels[:]).reshape(64, 64, 4)[..., 3]
assert a[:, 8:24].mean() < 0.1 and a[:, 40:56].mean() > 0.9, (a[:, 8:24].mean(), a[:, 40:56].mean())  # cut-out survives
assert a_op.min() > 0.99, "OPAQUE must stay opaque"
assert 0.3 < r["stats"]["alpha_mean"] < 0.7, r["stats"]
alpha_node = r["material"].node_tree.nodes
assert any(n.type == "MATH" and n.operation == "GREATER_THAN" for n in alpha_node), "MASK material lost its cutoff node"
for bad_kw, msg in (({"alpha": "CUT"}, "alpha must be"), ({"alpha": "MASK", "maps": ("normal",)}, "base")):
    n_mat, mats_before = len(bpy.data.materials), list(leaf_lo.data.materials)
    try:
        bake_high_to_low([leaf_hi], leaf_lo, 64, "/tmp", **{"maps": ("base",), **bad_kw})  # ray-miss check left ON
        raise AssertionError(f"accepted {bad_kw}")
    except ValueError as e:
        assert msg in str(e), e
    assert len(bpy.data.materials) == n_mat and list(leaf_lo.data.materials) == mats_before, "an invalid alpha must fail before the low's material is replaced"

print("ALL PASS")
