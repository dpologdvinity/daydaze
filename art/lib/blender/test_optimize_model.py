"""Self-test for optimize_model. Run:

  nice -n 19 timeout 900 blender --background --factory-startup --python-exit-code 1 \
      --python art/lib/blender/test_optimize_model.py -- /tmp/optimize/selftest

Builds a ~40k-triangle bumpy mesh with 3 materials, optimizes it to the hero
budget and asserts: <= 8k tris, <= 4 materials, 1k maps, qa_glb passes, the
baked normal map is not flat and silhouette IoU >= 0.97. Also checks the error
paths (unusable rigs, empty selection, bad budget/name/max_tris/atlas, too many input
triangles), a mirrored (negative-scale) copy, shared glass/alpha-cut materials,
Mirror modifiers, every reduction method, the Quadriflow fallback, and that the
scene is left exactly as it was (also after a failure).

These are Blender self-tests: CI does not run them. Run them with the command above.
"""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import optimize_model as om  # noqa: E402
from optimize_model import _clean  # noqa: E402


def optimize_to_budget(*args, **kwargs):  # noqa: ANN002, ANN003, ANN202
    """These tests exercise the reduce-and-bake path, so they ask for ``plan="bake"``: models that already fit the budget
    would otherwise take the repack fast path (tested in test_optimize_gaps.py)."""
    kwargs.setdefault("plan", "bake")
    return om.optimize_to_budget(*args, **kwargs)



out_dir = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/optimize/selftest"
os.makedirs(out_dir, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


def make_high() -> bpy.types.Object:
    """The 40k-triangle test model: a non-uniformly scaled, noise-displaced sphere split into three material bands."""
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



def scene_state(ob: bpy.types.Object) -> tuple[object, ...]:
    """Everything the optimizer must not change on a source object, as comparable values."""
    co = np.array([tuple(v.co) for v in ob.data.vertices], dtype=np.float64)
    return (len(ob.data.vertices), hashlib.sha1(co.tobytes()).hexdigest(), tuple(round(x, 5) for x in ob.scale),
            tuple(round(x, 5) for x in ob.location), [m.name for m in ob.data.materials], ob.hide_render, ob.hide_viewport)


def counts() -> tuple[int, ...]:
    """Datablock counts (objects, meshes, materials, images, node groups, cameras, lights) used to prove an optimizer run leaves nothing behind."""
    d = bpy.data
    return (len(d.objects), len(d.meshes), len(d.materials), len([i for i in d.images if i.name != "Render Result"]),  # Blender's own render buffer is not ours
            len(d.node_groups), len(d.cameras), len(d.lights))


state_before, counts_before = scene_state(high), counts()
res = optimize_to_budget([high], budget="hero", out_dir=out_dir, name="selftest")
assert scene_state(high) == state_before, "source object was modified"
assert counts() == counts_before, (counts(), counts_before)  # temporaries cleaned up
assert res["method_used"] == "voxel" and res["fallback_reason"] is None, res
print("RESULT", {k: res[k] for k in ("method_used", "pass", "after", "silhouette_iou", "bake_seconds", "appearance_delta")})
assert res["pass"], res["qa"]["failures"]
assert res["after"]["tris"] <= 8000 and res["after"]["materials"] <= 4, res["after"]
assert all(t.endswith(("1024x1024", "512x512")) for t in res["after"]["textures"]), res["after"]["textures"]
assert res["bake_stats"]["normal_std"] > 0.01, res["bake_stats"]
assert res["silhouette_iou"] >= 0.97, res["silhouette_iou"]
assert (res["before"]["tris"], res["before"]["materials"]) == (tris, 3), res["before"]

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
doc = subprocess.run(["node", "-e", "const b=require('fs').readFileSync(process.argv[1]);console.log(b.subarray(20,20+b.readUInt32LE(12)).toString())", res3["glb"]],
                     capture_output=True, text=True, check=True).stdout
# optimized GLB is meshopt-compressed but its JSON still lists materials
mats = {m["name"]: m for m in json.loads(doc)["materials"]}
leaf_m = next(m for n, m in mats.items() if "leaf" in n)
glass_m = next(m for n, m in mats.items() if "glass" in n)
assert leaf_m.get("alphaMode") == "MASK", leaf_m
assert "KHR_materials_transmission" in glass_m.get("extensions", {}) and glass_m.get("alphaMode") != "BLEND", glass_m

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
    """Number of triangles that degenerate once positions are quantized to 14 bits (what meshopt does on export)."""
    co = np.array([tuple(v.co) for v in ob.data.vertices])
    q = np.round((co - co.min(0)) / (np.ptp(co, axis=0).max() / 16383)).astype(int)
    return sum(len({tuple(q[i]) for i in p.vertices}) < 3 for p in ob.data.polygons)


assert collapsed(sl) >= 1
_clean(sl)
assert collapsed(sl) == 0, collapsed(sl)

# Shared materials: 3 leaf cards + 3 tumblers sharing ONE alpha-cut and ONE glass material -> 2 materials, not 6.
shared = []
for i in range(3):
    bpy.ops.mesh.primitive_plane_add(size=0.2, location=(10 + i, 0, 0.1))
    shared.append(bpy.context.active_object)
    shared[-1].data.materials.append(lm)
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.03, depth=0.06, location=(10 + i, 1, 0.03))
    shared.append(bpy.context.active_object)
    shared[-1].data.materials.append(glass.data.materials[0])
res4 = optimize_to_budget(shared, budget="hero", out_dir=out_dir, name="selftest_shared", measure=False)
assert res4["pass"] and res4["after"]["materials"] == 2 and len(res4["after"]["textures"]) <= 1, res4["after"]

# Evaluated mesh: a Mirror modifier is baked in (half sphere mirrored on X is a full 1 m wide sphere).
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=0.5, location=(0, 8, 0))
half = bpy.context.active_object
bm = bmesh.new()
bm.from_mesh(half.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x < -1e-4], context="FACES")
bm.to_mesh(half.data)
bm.free()
half.modifiers.new("mirror", "MIRROR")
half.data.materials.append(_mat("halfmat"))
assert max(v.co.x for v in half.data.vertices) - min(v.co.x for v in half.data.vertices) < 0.55
res5 = optimize_to_budget([half], budget="small", out_dir=out_dir, name="selftest_mirror_mod", measure=False)
assert all("flat normal" in f for f in res5["qa"]["failures"]), res5["qa"]["failures"]  # a smooth sphere has no detail to bake
assert res5["after"]["bbox_m"][0] > 0.95, res5["after"]  # glTF x = Blender x

# Reduction methods on a ~10k-triangle single-material sphere, plus max_tris and keep_uv.
bpy.ops.mesh.primitive_uv_sphere_add(segments=100, ring_count=50, radius=0.3, location=(0, 12, 0))
ball = bpy.context.active_object
bump = bpy.data.textures.new("ballbumps", "CLOUDS")
bump.noise_scale = 0.08
bd = ball.modifiers.new("bd", "DISPLACE")
bd.texture, bd.strength, bd.mid_level = bump, 0.06, 0.5
bpy.ops.object.modifier_apply(modifier="bd")  # bumps so the baked normal map is not flat
bpy.ops.object.shade_smooth()
ball.data.materials.append(_mat("ballmat"))
for meth in ("collapse", "twopass", "voxel"):
    r = optimize_to_budget([ball], budget="hero", out_dir=out_dir, name=f"selftest_{meth}", method=meth, measure=False)
    assert r["pass"] and r["after"]["tris"] <= 8000 and r["method_used"] == meth and r["fallback_reason"] is None, (meth, r["qa"]["failures"], r["after"])
r = optimize_to_budget([ball], out_dir=out_dir, name="selftest_cap", method="collapse", max_tris=3000, measure=False)
assert r["pass"] and r["after"]["tris"] <= 3000, r["after"]
bpy.ops.mesh.primitive_cube_add(size=0.3, location=(0, 14, 0))  # clean, non-overlapping cube-cross UVs
cube = bpy.context.active_object
cube.data.materials.append(_mat("cubemat"))
r = optimize_to_budget([cube], out_dir=out_dir, name="selftest_uv", method="collapse", keep_uv=True, measure=False)
assert r["uv_kept"] is True, r
r = optimize_to_budget([ball], out_dir=out_dir, name="selftest_uv2", method="collapse", keep_uv=False, measure=False)
assert r["uv_kept"] is False, r

# Quadriflow failure falls back to voxel and says so.
orig_quadriflow = om._quadriflow


def _boom(*_a: object, **_k: object) -> None:
    raise RuntimeError("injected failure")


om._quadriflow = _boom
try:
    r = optimize_to_budget([ball], out_dir=out_dir, name="selftest_fb", method="quadriflow", measure=False)
finally:
    om._quadriflow = orig_quadriflow
assert r["pass"] and r["method_used"] == "voxel" and "injected failure" in r["fallback_reason"], r

# A failure mid-run leaves sources visible and the data unchanged.
orig_qa = om._qa


def _bad_qa(*_a: object, **_k: object) -> dict[str, object]:
    raise RuntimeError("injected qa failure")


c0, st0 = counts(), scene_state(ball)
om._qa = _bad_qa
try:
    optimize_to_budget([ball], out_dir=out_dir, name="selftest_fail", measure=False)
except RuntimeError as e:
    assert "injected qa" in str(e)
else:
    raise AssertionError("expected failure")
finally:
    om._qa = orig_qa
assert counts() == c0 and scene_state(ball) == st0 and not ball.hide_render and not ball.hide_viewport

# Scan method, auto selection, shell dropping.
import bmesh  # noqa: E402


def _copy_of(src: bpy.types.Object, name: str) -> bpy.types.Object:
    """Linked duplicate of `src` with its own mesh copy, so a reduction never touches the source."""
    o = src.copy()
    o.data = src.data.copy()
    o.name = name
    bpy.context.scene.collection.objects.link(o)
    return o


low_scan = _copy_of(high, "scan_low")
used, why = om.reduce_mesh(low_scan, 6000, "scan", high)
assert used == "scan" and why is None and om._tris(low_scan) <= 6000, (used, om._tris(low_scan))

debris = bpy.data.objects.new("debris", bpy.data.meshes.new("debris"))
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=1.0)
for i in range(3):  # three floating cubes: 6 faces each, far below 1% of the faces
    bmesh.ops.create_cube(bm, size=0.05, matrix=Matrix.Translation((3 + i, 0, 0)))
bm.to_mesh(debris.data)
bm.free()
bpy.context.scene.collection.objects.link(debris)
n_faces = len(debris.data.polygons)
assert om._drop_small_shells(debris, 0.02) == 18 and len(debris.data.polygons) == n_faces - 18

om.AUTO_GOOD_IOU = 2.0  # these auto tests need BOTH candidates to run (the early stop has its own test below)
# auto: runs both candidates, picks one, and leaves nothing behind but the reduced copy; the source is untouched.
auto_low = _copy_of(high, "auto_low")
c0, st0 = counts(), scene_state(high)
used, why = om.reduce_mesh(auto_low, 6000, "auto", high)
assert counts() == c0, (counts(), c0)  # no new objects, meshes, materials or images from the losing candidate
assert scene_state(high) == st0, "auto changed the source"
assert used in om.AUTO_CANDIDATES and why is None and om._tris(auto_low) <= 6000, (used, om._tris(auto_low))
assert set(kv.split("=", 1)[0] for kv in auto_low["auto_scores"].split(", ")) == set(om.AUTO_CANDIDATES)

# A candidate that fails (any exception type) is skipped and also leaves nothing behind.
_orig_scan = om._scan
def _boom(obj, target):
    raise ValueError("bmesh exploded (simulated)")
om._scan = _boom
try:
    fail_low = _copy_of(high, "auto_fail")
    c1 = counts()
    used, _ = om.reduce_mesh(fail_low, 6000, "auto", high)
    assert used == "voxel" and "scan=failed" in fail_low["auto_scores"], (used, fail_low["auto_scores"])
    assert counts() == c1, (counts(), c1)
finally:
    om._scan = _orig_scan
om.AUTO_GOOD_IOU = 0.985

# Foliage cards: 600 alpha-cut quads are kept whole (not decimated), counted, exported as alphaMode MASK.
def _canopy(n: int, mat: bpy.types.Material) -> bpy.types.Object:
    """n small alpha-cut quads scattered near x=12 (foliage cards) sharing material `mat`."""
    rng = np.random.default_rng(1)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    for _ in range(n):
        c = rng.normal(0, 0.5, 3) + (12, 0, 1.5)
        vs = [bm.verts.new((c[0] + dx, c[1] + dy, c[2])) for dx, dy in ((-.05, -.05), (.05, -.05), (.05, .05), (-.05, .05))]
        f = bm.faces.new(vs)
        for lp, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1)), strict=True):
            lp[uvl].uv = uv
    me = bpy.data.meshes.new("canopy")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    ob = bpy.data.objects.new("canopy", me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _leaf_mat() -> bpy.types.Material:
    """Right half opaque green; left half transparent with BLACK hidden color (the dark-fringe case)."""
    m = _mat("leaf_bleed")
    im = bpy.data.images.new("leaf_bleed_img", 64, 64, alpha=True)
    p = np.zeros((64, 64, 4), dtype=np.float32)
    p[:, 32:] = (0.1, 0.7, 0.1, 1.0)
    im.pixels.foreach_set(p.ravel())
    t = m.node_tree.nodes.new("ShaderNodeTexImage")
    t.image = im
    pr = m.node_tree.nodes["Principled BSDF"]
    m.node_tree.links.new(t.outputs["Color"], pr.inputs["Base Color"])
    m.node_tree.links.new(t.outputs["Alpha"], pr.inputs["Alpha"])
    return m


lm2 = _leaf_mat()
try:  # cards that alone fill the budget fail early, before any bake, with advice
    optimize_to_budget([_canopy(3400, lm2), _copy_of(body, "budget_body")], budget="hero", out_dir=out_dir, name="selftest_cardbudget",
                       plan="bake")  # an in-budget model would take the repack path, which never reduces or bakes, so the guard is not needed there
except ValueError as e:
    assert "make_far_lod" in str(e) and "80%" in str(e), e
else:
    raise AssertionError("over-budget cards accepted")
cards = _canopy(600, lm2)
trunk_body = _copy_of(body, "card_body")
trunk_body.location.x = 12.0
res_c = optimize_to_budget([cards, trunk_body], budget="hero", out_dir=out_dir, name="selftest_cards")
assert res_c["pass"] and res_c["cards"] == 600, res_c
assert res_c["after"]["tris"] >= 1200, res_c["after"]  # 600 quads = 1200 triangles survive
assert max(int(t.split()[-1].split("x")[0]) for t in res_c["after"]["textures"]) <= 1024
doc_c = subprocess.run(["node", "-e", "const b=require('fs').readFileSync(process.argv[1]);console.log(b.subarray(20,20+b.readUInt32LE(12)).toString())", res_c["glb"]],
                       capture_output=True, text=True, check=True).stdout
assert any(m.get("alphaMode") == "MASK" for m in json.loads(doc_c)["materials"]), doc_c[:400]

# The exported alpha texture keeps the bleed: a texel under alpha 0 next to the opaque green is green, not black.
PROBE = (
    "const fs=require('fs'),sharp=require('sharp');(async()=>{const b=fs.readFileSync(process.argv[1]);"
    "const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));const bin=b.subarray(28+b.readUInt32LE(12));"
    "const m=j.materials.find(x=>x.alphaMode==='MASK');const t=j.textures[m.pbrMetallicRoughness.baseColorTexture.index];"
    "const src=(t.extensions&&t.extensions.EXT_texture_webp&&t.extensions.EXT_texture_webp.source)??t.source;"
    "const v=j.bufferViews[j.images[src].bufferView];const {data,info}=await sharp(bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)).ensureAlpha().raw().toBuffer({resolveWithObject:true});"
    "const px=(x,y)=>Array.from(data.subarray((y*info.width+x)*4,(y*info.width+x)*4+4));"
    "console.log(JSON.stringify({w:info.width,hidden:px(30,32),opaque:px(40,32)}));})()"
)
REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
for glb_path in (os.path.join(out_dir, "selftest_cards.glb"), res_c["glb"]):  # raw PNG export, then the webp-optimized one
    probe = json.loads(subprocess.run(["node", "-e", PROBE, glb_path], capture_output=True, text=True, check=True, cwd=REPO).stdout)
    r, g, bl, a = probe["hidden"]
    assert probe["opaque"][1] > 120 and probe["opaque"][3] > 200, probe
    assert g > 80 and g > r and g > bl, f"hidden texel next to the leaf is not green (bleed lost) in {os.path.basename(glb_path)}: {probe}"

# Clear coat reaches the exported GLB through optimize_to_budget(clearcoat=...).
coat_body = _copy_of(body, "coat_body")
res_cc = optimize_to_budget([coat_body], budget="small", out_dir=out_dir, name="selftest_coat", atlas=512, clearcoat=(1.0, 0.05), measure=False)
doc_cc = json.loads(subprocess.run(["node", "-e", "const b=require('fs').readFileSync(process.argv[1]);console.log(b.subarray(20,20+b.readUInt32LE(12)).toString())", res_cc["glb"]],
                                   capture_output=True, text=True, check=True).stdout)
assert "KHR_materials_clearcoat" in doc_cc["materials"][0]["extensions"], doc_cc["materials"][0]


# --- weld: seam-split cube-sphere (the glTF importer's pile of shells) must not turn into shards under collapse.
import math


def make_split_sphere(n: int = 24, block: int = 4) -> bpy.types.Object:
    """Cube-sphere with every edge between 'UV blocks' split into separate vertices."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=n, use_grid_fill=True)
    for v in bm.verts:
        v.co = v.co.normalized() * 0.5
    bm.faces.ensure_lookup_table()

    def blk(f: object) -> tuple[int, ...]:
        c = f.calc_center_median()
        return tuple(int(math.floor((c[i] + 0.5) * block)) for i in range(3)) + (max(range(3), key=lambda i: abs(c[i])),)

    seam = [e for e in bm.edges if len(e.link_faces) == 2 and blk(e.link_faces[0]) != blk(e.link_faces[1])]
    bmesh.ops.split_edges(bm, edges=seam)
    me = bpy.data.meshes.new("split_sphere")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("split_sphere", me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def spike_fraction(ob: bpy.types.Object) -> float:
    """Share of triangles whose normal is more than 40 degrees off the radial direction (sphere shards)."""
    ob.data.calc_loop_triangles()
    bad = 0
    for t in ob.data.loop_triangles:
        c = sum((ob.data.vertices[i].co for i in t.vertices), Vector()) / 3
        bad += t.area < 1e-12 or math.degrees(t.normal.angle(c.normalized())) > 40
    return bad / max(len(ob.data.loop_triangles), 1)


frac = {}
for weld_flag in (False, True):
    src_sphere = make_split_sphere()
    assert len(src_sphere.data.vertices) > 0.6 * 3 * len(src_sphere.data.polygons) * 0.5  # genuinely split: far more verts than a welded sphere
    work = _copy_of(src_sphere, f"split_work_{weld_flag}")
    om.reduce_mesh(work, 400, "collapse", src_sphere, weld=weld_flag)
    frac[weld_flag] = spike_fraction(work)
assert frac[True] == 0.0 and frac[False] > 0.02, frac  # shards without the weld, none with it
print("WELD spike fraction without/with:", frac)

# --- planar_deg: noisy walls and roof of a box-with-roof stay flat (face normals cluster on 7 directions).
rng = np.random.default_rng(5)


def make_house(noise: float) -> bpy.types.Object:
    """Box with a gable roof, subdivided and jittered by `noise` meters, for the planar-dissolve test."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * 4.0, v.co.y * 3.0, v.co.z * 2.5 + 1.25))
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=14, use_grid_fill=True)
    for v in bm.verts:
        if v.co.z > 2.49:  # gable roof, ridge along X at y=0
            v.co.z = 2.5 + (1.5 - abs(v.co.y)) * 0.8
    for v in bm.verts:
        v.co += Vector(rng.normal(0, noise, 3).tolist())
    me = bpy.data.meshes.new("house_hi")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("house_hi", me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


IDEAL = [Vector(d) for d in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, -1))] + [Vector((0, 0.8, 1)).normalized(), Vector((0, -0.8, 1)).normalized()]


def flat_area_fraction(ob: bpy.types.Object, tol_deg: float = 1.0) -> float:
    """Share of triangle area whose normal is within ``tol_deg`` of one of the 7 ideal wall/roof normals."""
    ob.data.calc_loop_triangles()
    good = total = 0.0
    for t in ob.data.loop_triangles:
        total += t.area
        if min(math.degrees(t.normal.angle(i)) for i in IDEAL) < tol_deg:
            good += t.area
    return good / total


pl = {}
house_hi = make_house(0.004)
for pd in (None, 6.0):
    work = _copy_of(house_hi, f"house_{pd}")
    om.reduce_mesh(work, 1200, "collapse", house_hi, planar_deg=pd)
    pl[pd] = (flat_area_fraction(work), om._tris(work))
assert pl[6.0][0] >= 0.95 and pl[6.0][1] <= 1200 and pl[None][0] < 0.6, pl
try:
    optimize_to_budget([ball], out_dir=out_dir, name="x", planar_deg=90)
    raise AssertionError("planar_deg=90 accepted")
except ValueError as e:
    assert "planar_deg" in str(e), e

# --- auto guards: early stop when the first candidate is good, skip on a huge mesh, skip on an exhausted time budget.
def auto_run(**over: object) -> tuple[str, dict[str, str]]:
    """Run method="auto" with temporary overrides of om module constants; returns (method used, per-candidate scores)."""
    saved = {k: getattr(om, k) for k in over}
    for k, v in over.items():
        setattr(om, k, v)
    try:
        w = _copy_of(high, "auto_guard")
        used, _ = om.reduce_mesh(w, 6000, "auto", high)
        return used, dict(kv.split("=", 1) for kv in w["auto_scores"].split(", "))
    finally:
        for k, v in saved.items():
            setattr(om, k, v)


used, sc = auto_run(AUTO_GOOD_IOU=0.0)
assert used == "voxel" and sc["scan"].startswith("skipped: first candidate"), sc
used, sc = auto_run(AUTO_GOOD_IOU=2.0, AUTO_SLOW_TRIS=1000)
assert sc["scan"].startswith("skipped:") and "tris >" in sc["scan"], sc
om.AUTO_GOOD_IOU = 2.0
w = _copy_of(high, "auto_budget")
used, _ = om.reduce_mesh(w, 6000, "auto", high, time_budget_s=1e-6)  # spent right after the first candidate
assert "time budget" in w["auto_scores"] and used == "voxel", w["auto_scores"]
om.AUTO_GOOD_IOU = 0.985

# --- voxel stuck -> scan fallback (explicit voxel and auto), with the reason reported.
orig_voxel = om._voxel


def stuck_first_call() -> dict[str, int]:
    """Make the FIRST _voxel call raise the real 'decimation stuck' error (scan's own _voxel call then works)."""
    calls = {"n": 0}

    def _stuck_once(obj: object, size: float) -> None:
        calls["n"] += 1
        if calls["n"] == 1:
            raise RuntimeError("decimation stuck at 10310 tris (target 3500)")
        orig_voxel(obj, size)

    om._voxel = _stuck_once
    return calls


try:
    stuck_first_call()
    w = _copy_of(high, "voxel_stuck")
    used, why = om.reduce_mesh(w, 6000, "voxel", high)
    assert used == "scan" and why and "decimation stuck" in why and om._tris(w) <= 6000, (used, why)
finally:
    om._voxel = orig_voxel
try:
    stuck_first_call()
    w = _copy_of(high, "auto_stuck")
    used, why = om.reduce_mesh(w, 6000, "auto", high)
    assert used == "scan" and why and "decimation stuck" in why, (used, why, w["auto_scores"])
finally:
    om._voxel = orig_voxel
    om.AUTO_GOOD_IOU = 0.985

# Guards.
for kwargs, msg in (({"name": "a/b"}, "name"), ({"name": "x", "clearcoat": (2.0, 0.1)}, "clearcoat"), ({"name": "x", "max_tris": 0}, "max_tris"),
                    ({"name": "x", "max_input_tris": 100}, "max_input_tris"),
                    ({"name": "x", "budget": "large", "atlas": 2048}, "texture cap"),
                    ({"name": "x", "budget": "small", "atlas": 1024}, "texture cap")):
    try:
        optimize_to_budget([ball], out_dir=out_dir, **kwargs)
    except ValueError as e:
        assert msg in str(e), (kwargs, e)
    else:
        raise AssertionError(f"expected ValueError for {kwargs}")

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
for objs_, msg in (([skinned], "no armature with bones"), ([skinned, arm], "no armature with bones")):  # an armature without bones
    try:
        optimize_to_budget(objs_, out_dir=out_dir, name="x")
    except ValueError as e:
        assert msg in str(e), e
    else:
        raise AssertionError("an armature without bones must be refused")
for kw, msg in (({"skinned": False}, "skinned=False"), ({"skinned": True}, "skinned=True")):
    try:
        optimize_to_budget([skinned] if kw["skinned"] is False else [ball], out_dir=out_dir, name="x", **kw)
    except ValueError as e:
        assert msg in str(e), e
    else:
        raise AssertionError(f"expected ValueError for {kw}")

assert np.isfinite(res["silhouette_iou"])

# --- skinned path: a two-bone tube bent 70 degrees. Reduced with the rig kept, the bent silhouette must still match.
from rig_fixture import make_rigged_tube, pose_bent  # noqa: E402

rig_arm, rig_tube = make_rigged_tube(rings=60, around=32)
rig_tris = om._tris(rig_tube)
bent_iou = {}
for flag in (False, True):  # the ORIGINAL really changes shape when bent, so the check below means something
    pose_bent(rig_arm, flag)
    bent_iou[flag] = om._bake_pose([rig_tube], f"orig_{flag}")
assert om._silhouette_iou(bent_iou[False], bent_iou[True]) < 0.9, "the bend does not change the silhouette: the test would prove nothing"
for o in (*bent_iou[False], *bent_iou[True]):
    bpy.data.objects.remove(o)
rig_arm.data.pose_position = "POSE"
rig_arm.animation_data.action = bpy.data.actions["bend"]  # state that must be restored
decoy = bpy.data.objects.new("decoy", None)  # an unrelated object with its own action: must not count as a rig action
bpy.context.scene.collection.objects.link(decoy)
decoy.keyframe_insert("location", frame=3)
assert any(a.name != "bend" for a in bpy.data.actions), "decoy action missing"
bpy.context.scene.frame_set(7)  # the run moves the timeline for the pose check and must put it back
c_rig, st_rig = counts(), scene_state(rig_tube)
rr = optimize_to_budget([rig_arm, rig_tube], budget="small", out_dir=out_dir, name="selftest_rig", max_tris=300, atlas=256)
assert rr["pass"] and rr["after"]["tris"] <= 300 and rr["before"]["tris"] == rig_tris, (rr["qa"]["failures"], rr["after"])
sk = rr["skinned"]
assert sk["bones"] == 2 and sk["actions"] == ["bend"], sk  # the decoy's action is not the rig's
assert set(sk["pose_iou"]) == {"rest", "bend"}, sk["pose_iou"]
assert bpy.context.scene.frame_current == 7, bpy.context.scene.frame_current
assert sk["pose_iou"]["rest"] >= 0.97 and sk["pose_iou"]["bend"] >= 0.95, sk["pose_iou"]  # weights kept: reduced bends like the original
assert rr["silhouette_iou"] <= min(sk["pose_iou"].values()) + 1e-6
with open(rr["glb"], "rb") as fh:
    raw = fh.read()
gj = json.loads(raw[20 : 20 + int.from_bytes(raw[12:16], "little")])
assert len(gj["skins"]) == 1 and len(gj["skins"][0]["joints"]) == 2 and len(gj["animations"]) == 1, (gj.get("skins"), gj.get("animations"))
assert counts() == c_rig and scene_state(rig_tube) == st_rig, "the rig run left temporary data behind or changed the source"
assert rig_arm.data.pose_position == "POSE" and rig_arm.animation_data.action.name == "bend" and not bpy.data.actions["bend"].use_fake_user
assert len(rig_tube.modifiers) == 1 and len(rig_tube.vertex_groups) == 2

# two meshes with different materials on one rig, budget of ONE material: the groups merge into one atlas
rig_tube2 = rig_tube.copy()
rig_tube2.data = rig_tube.data.copy()
rig_tube2.data.materials.clear()
rig_tube2.data.materials.append(_mat("tube2_mat"))
bpy.context.scene.collection.objects.link(rig_tube2)
rm = optimize_to_budget([rig_arm, rig_tube, rig_tube2], budget="small", out_dir=out_dir, name="selftest_rig_merge", max_tris=400, atlas=256, max_materials=1, measure=False)
assert rm["after"]["materials"] == 1 and len(rm["skinned"]["groups"]) == 1 and rm["after"]["tris"] <= 400, (rm["qa"], rm["skinned"]["groups"])
assert all("flat normal" in f for f in rm["qa"]["failures"]), rm["qa"]["failures"]  # two coincident smooth tubes have no normal detail; nothing else may fail

# ---- refusals and guards of the skinned path (each leaves the scene as it was)
c0 = counts()
sk_arm2, sk_tube2 = make_rigged_tube(rings=8, around=6)
sk_tube2.shape_key_add(name="Basis")
sk_tube2.shape_key_add(name="Smile")
arm_a, tube_a = make_rigged_tube(rings=8, around=6)
arm_b, tube_b = make_rigged_tube(rings=8, around=6)  # same material name pattern, a different armature
for objs_, kw, msg in (([sk_arm2, sk_tube2], {}, "shape keys"),
                       ([arm_a, tube_a, arm_b, tube_b], {}, "armatures"),
                       ([rig_arm, rig_tube], {"max_input_tris": 100}, "max_input_tris"),
                       ([rig_arm, rig_tube], {"method": "collapse"}, "would be ignored"),
                       ([rig_arm, rig_tube], {"planar_deg": 6.0}, "planar_deg"),
                       ([rig_arm, rig_tube], {"clearcoat": (1.0, 0.1)}, "clearcoat"),
                       ([rig_arm, rig_tube], {"keep_uv": False}, "keep_uv")):
    try:
        optimize_to_budget(objs_, out_dir=out_dir, name="x", **kw)
    except ValueError as e:
        assert msg in str(e), (msg, e)
    else:
        raise AssertionError(f"expected ValueError containing {msg!r}")

# ---- a failure midway through the skinned path (after the Decimate) restores everything
orig_smooth = om.smooth_by_angle


def _boom_after_decimate(obj: object, *a_: object, **k_: object) -> None:
    raise RuntimeError("injected failure after decimate")


c_mid, st_mid = counts(), scene_state(rig_tube)
bpy.context.scene.frame_set(9)
om.smooth_by_angle = _boom_after_decimate
try:
    optimize_to_budget([rig_arm, rig_tube], budget="small", out_dir=out_dir, name="selftest_rig_fail", max_tris=300, atlas=256)
    raise AssertionError("the injected failure did not surface")
except RuntimeError as e:
    assert "injected failure" in str(e), e
finally:
    om.smooth_by_angle = orig_smooth
assert counts() == c_mid and scene_state(rig_tube) == st_mid, "skinned failure left temporary data behind"
assert bpy.context.scene.frame_current == 9 and rig_arm.data.pose_position == "POSE" and rig_arm.animation_data.action.name == "bend"
assert not bpy.data.actions["bend"].use_fake_user and len(rig_tube.modifiers) == 1
bpy.context.scene.frame_set(7)


# invalid rigs are refused with a clear message, and nothing is half-done
bad_arm, bad_tube = make_rigged_tube(rings=10, around=8, with_weights=False)
bad_tube.name = "noweights"
bad_arm2, bad_tube2 = make_rigged_tube(rings=10, around=8)
for g in bad_tube2.vertex_groups:
    g.name = "wrong_" + g.name
for objs_, msg in (([bad_arm, bad_tube], "no vertex groups"), ([bad_arm2, bad_tube2], "no vertex group matches"),
                   ([rig_arm, rig_tube, ball], "mixed selection")):
    try:
        optimize_to_budget(objs_, out_dir=out_dir, name="x")
    except ValueError as e:
        assert msg in str(e), (msg, e)
    else:
        raise AssertionError(f"expected ValueError containing {msg!r}")


# Real CLI path on an IMPORTED glTF: two objects + an empty (kitbash.normalize deletes empties, which
# once left None entries in the view layer), run as a subprocess exactly as documented.
tmp = os.path.join(out_dir, "cli")
os.makedirs(tmp, exist_ok=True)
gltf = os.path.join(tmp, "model.gltf")
bpy.ops.object.select_all(action="DESELECT")
cli_objs = [ball, cube]
empty = bpy.data.objects.new("rootEmpty", None)
bpy.context.scene.collection.objects.link(empty)
ball.parent = empty
ball.select_set(True)
cube.select_set(True)
empty.select_set(True)
bpy.ops.export_scene.gltf(filepath=gltf, export_format="GLTF_SEPARATE", use_selection=True)
cp = subprocess.run(
    ["blender", "--background", "--factory-startup", "--python-exit-code", "1", "--python", os.path.join(HERE, "optimize_model.py"),
     "--", "--in", gltf, "--budget", "hero", "--out", os.path.join(tmp, "out"), "--name", "clitest"],
    capture_output=True, text=True, timeout=900, check=False,
)
line = next((ln for ln in cp.stdout.splitlines() if ln.startswith("OPTIMIZE_RESULT ")), None)
assert cp.returncode == 0 and line, (cp.returncode, cp.stdout[-1500:], cp.stderr[-800:])
cli_res = json.loads(line.split(" ", 1)[1])
assert cli_res["method_used"] == "voxel" and cli_res["pass"], cli_res["qa"]
assert cli_res["after"]["tris"] <= 8000 and cli_res["after"]["materials"] <= 4, cli_res["after"]
# CLI on a RIGGED glTF (armature + skinned mesh): the skinned path runs from the command line too.
rig_dir = os.path.join(out_dir, "cli_rig")
os.makedirs(rig_dir, exist_ok=True)
rig_gltf = os.path.join(rig_dir, "rig.glb")
bpy.ops.object.select_all(action="DESELECT")
rig_arm.select_set(True)
rig_tube.select_set(True)
bpy.context.view_layer.objects.active = rig_arm
bpy.ops.export_scene.gltf(filepath=rig_gltf, export_format="GLB", use_selection=True)
cp = subprocess.run(
    ["blender", "--background", "--factory-startup", "--python-exit-code", "1", "--python", os.path.join(HERE, "optimize_model.py"),
     "--", "--in", rig_gltf, "--budget", "small", "--max-tris", "300", "--atlas", "256", "--long-axis", "any", "--rotate-z", "90",
     "--max-bones", "2", "--out", os.path.join(rig_dir, "out"), "--name", "clirig"],
    capture_output=True, text=True, timeout=900, check=False,
)
line = next((ln for ln in cp.stdout.splitlines() if ln.startswith("OPTIMIZE_RESULT ")), None)
assert cp.returncode == 0 and line, (cp.returncode, cp.stdout[-1500:], cp.stderr[-800:])
rig_res = json.loads(line.split(" ", 1)[1])
assert rig_res["method_used"] == "skinned-collapse" and rig_res["pass"] and rig_res["skinned"]["bones"] == 2, rig_res["qa"]
assert rig_res["qa"]["rig"]["joints"] == 2 and rig_res["qa"]["rig"]["animations"] >= 1, rig_res["qa"]["rig"]  # the test scene holds several actions

assert len(cli_objs) == 2
print("OPTIMIZE SELFTEST PASS")
