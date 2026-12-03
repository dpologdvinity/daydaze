"""Self-test for the bake/export pipeline. Run:

  nice -n 19 blender --background --factory-startup --python-exit-code 1 \
      --python art/lib/blender/test_bake_pipeline.py -- /tmp/bake-test/selftest

Bakes a bumpy high-poly onto a ~500-tri UV sphere and asserts: the normal map
is not flat, ORM channels hold the expected AO / roughness / metallic values,
the glTF has MASK alpha when asked, and the optimized GLB passes qa_glb.mjs.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from bake_pipeline import bake_high_to_low, build_low_material, default_ao_samples, estimate_minutes  # noqa: E402
from export_pipeline import export_glb  # noqa: E402

REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
out_dir = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/bake-test/selftest"
os.makedirs(out_dir, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)

# High: subdivided cube pushed toward a sphere, then noise-displaced bumps.
bpy.ops.mesh.primitive_cube_add(size=2)
high = bpy.context.active_object
high.name = "high"
sub = high.modifiers.new("sub", "SUBSURF")
sub.levels = sub.render_levels = 1
high.modifiers.new("subdiv", "SUBSURF")  # keeps the shape rounded
high.modifiers["subdiv"].subdivision_type = "SIMPLE"
high.modifiers["subdiv"].levels = 5
cast = high.modifiers.new("cast", "CAST")
cast.factor = 0.6
tex = bpy.data.textures.new("bumps", "CLOUDS")
tex.noise_scale = 0.25
disp = high.modifiers.new("disp", "DISPLACE")
disp.texture, disp.strength, disp.mid_level = tex, 0.08, 0.5
dg = bpy.context.evaluated_depsgraph_get()
high.data = bpy.data.meshes.new_from_object(high.evaluated_get(dg))
high.modifiers.clear()
mat = bpy.data.materials.new("hi_mat")
mat.use_nodes = True
p = mat.node_tree.nodes["Principled BSDF"]
p.inputs["Base Color"].default_value = (0.8, 0.1, 0.1, 1)
p.inputs["Roughness"].default_value = 0.4
p.inputs["Metallic"].default_value = 0.8  # a diffuse color bake of this would be dark
high.data.materials.append(mat)
bpy.ops.object.shade_smooth()

# Low: UV sphere with ~480 triangles.
bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=13, radius=1.0)
low = bpy.context.active_object
low.name = "low"
bpy.ops.object.shade_smooth()
tris = sum(len(p.vertices) - 2 for p in low.data.polygons)
assert 400 <= tris <= 600, tris

assert default_ao_samples(44_000, 2048) == 24 and default_ao_samples(500, 1024) == 64
idle, loaded = estimate_minutes(44_000, 2048, 128)
assert 8 < loaded < 30 and idle == loaded / 4, (idle, loaded)  # the 13+ min case from the sneaker bench
try:
    bake_high_to_low([high], low, 1536, out_dir)
except ValueError as e:
    assert "power of two" in str(e), e
else:
    raise AssertionError("1536 must be refused")

res = bake_high_to_low([high], low, 512, out_dir, name="selftest", extrusion=0.15, max_ray_distance=0.4)
st = res["stats"]
print("STATS", json.dumps(st))
assert st["normal_std"] > 0.01, f"normal map is flat: {st['normal_std']}"
assert st["ao_min"] < 0.95 and st["ao_mean"] > 0.2, st
assert abs(st["rough_mean"] - 0.4) < 0.05, st
assert abs(st["metal_mean"] - 0.8) < 0.05, st  # metallic survived (emission trick)
assert set(res["paths"]) == {"base", "normal", "orm"}, res["paths"]  # no emission on the high-poly

# alphaMode via material setup only: MASK from a Math node, no JSON patching.
build_low_material(res["material"], res["paths"], alpha="MASK")
bpy.data.objects.remove(high, do_unlink=True)
glb = os.path.join(out_dir, "selftest.glb")
info = export_glb([low], glb)
doc_raw = open(glb, "rb").read()
jlen = int.from_bytes(doc_raw[12:16], "little")
gl = json.loads(doc_raw[20 : 20 + jlen])
assert gl["materials"][0].get("alphaMode") == "MASK", gl["materials"][0]
assert "occlusionTexture" in gl["materials"][0], "AO not exported"
print("EXPORT", info)

# Loads in three.js with the game's loader stack and passes the budget.
r = subprocess.run(
    ["node", os.path.join(HERE, "qa_glb.mjs"), info["optimized"], "--max-tris", "1000"],
    cwd=REPO, capture_output=True, text=True, check=False,
)
print(r.stdout[-900:], r.stderr[-400:])
assert r.returncode == 0, "qa_glb.mjs failed"
print("SELFTEST PASS")
