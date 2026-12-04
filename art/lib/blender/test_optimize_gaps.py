"""Blender self-test for the optimizer additions: watchdog, repack plan, keep-parts, edit_maps + emission, studio scale. Run:

  nice -n 19 timeout 900 blender --background --factory-startup --python-exit-code 1 \
      --python art/lib/blender/test_optimize_gaps.py -- /tmp/optimize/gaps-test

Sections (each prints PASS lines; any failure raises and the exit code is nonzero):
  1. watchdog: StageTimeout names the stage, voxel size is coarsened for a huge area, a dense flat slab (the coffee-table
     stall) reduces with the voxel method, and method auto falls back to collapse when every candidate times out.
  2. repack: an in-budget model keeps byte-identical UVs, resizes maps, packs ORM and drops an unused map; plan values and refusals;
     the real cheeseburger when /tmp/benchmark/burger is present (otherwise SKIP is printed).
  3. keep_parts: a synthetic 3-part articulated model keeps names, parents and joint translations in the GLB, leaves the thin bar
     alone, reduces the dense parts, and a posed re-import matches the posed source silhouettes; the real lamp when cached.
  4. edit_maps hook and emission strength through optimize_to_budget(plan="bake").
  5. lookdev.studio(object_size_m=...) and size_scale.

Not run by CI (needs Blender).
"""

from __future__ import annotations

import json
import math
import os
import struct
import sys
import time

import bmesh
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import kitbash  # noqa: E402
import lookdev  # noqa: E402
import optimize_model as om  # noqa: E402
import ref_match  # noqa: E402

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/optimize/gaps-test"
os.makedirs(OUT, exist_ok=True)
REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
bpy.ops.wm.read_factory_settings(use_empty=True)


def ok(msg: str) -> None:
    print("PASS", msg, flush=True)


def glb_json(path: str) -> dict:
    b = open(path, "rb").read()
    n = struct.unpack_from("<I", b, 12)[0]
    return json.loads(b[20 : 20 + n])


def sphere(name: str, radius: float, seg: int, rings: int, loc: tuple[float, float, float] = (0, 0, 0)) -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=radius, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.data.name = name
    return o


def material(name: str, color: tuple[float, float, float, float] = (0.6, 0.3, 0.2, 1), emit: float = 0.0,
             maps: dict[str, tuple[int, bool]] | None = None) -> bpy.types.Material:
    """Principled material; ``maps`` {"base"|"rough"|"metal"|"unused": (px, linear)} become generated image nodes (wired except unused)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = color
    if emit:
        p.inputs["Emission Color"].default_value = (1.0, 0.5, 0.2, 1.0)
        p.inputs["Emission Strength"].default_value = emit
    rng = np.random.default_rng(5)
    for key, (px, linear) in (maps or {}).items():
        im = bpy.data.images.new(f"{name}_{key}", px, px, alpha=True)
        data = np.ones((px, px, 4), dtype=np.float32)
        data[..., :3] = rng.random((px, px, 1)).astype(np.float32) * 0.5 + (0.25 if key != "metal" else 0.0)
        kitbash.set_image_pixels(im, data, "Non-Color" if linear else "sRGB")
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = im
        if key == "base":
            nt.links.new(tex.outputs["Color"], p.inputs["Base Color"])
        elif key == "rough":
            nt.links.new(tex.outputs["Color"], p.inputs["Roughness"])
        elif key == "metal":
            nt.links.new(tex.outputs["Color"], p.inputs["Metallic"])
    return m


# ---------------------------------------------------------------------------------------------
# 1. watchdog
# ---------------------------------------------------------------------------------------------
om._WD.start("probe", 0.001)
time.sleep(0.01)
try:
    om._WD.beat("collapse pass 3")
    raise AssertionError("deadline not enforced")
except om.StageTimeout as e:
    assert "collapse pass 3" in str(e) and "probe" in str(e), str(e)
ok("StageTimeout names the stage")

cube = sphere("cube_probe", 0.5, 32, 16)
old_cap = om.MAX_VOXEL_FACES
om.MAX_VOXEL_FACES = 2000
om._WD.start("probe", None)
om._voxel(cube, 0.001)  # 1 mm voxels on a 0.5 m sphere would be ~3M faces
assert len(cube.data.polygons) < 20_000, len(cube.data.polygons)
om.MAX_VOXEL_FACES = old_cap
ok(f"voxel size coarsened to bound the remesh ({len(cube.data.polygons)} faces)")

# The coffee-table stall: a big flat top plus legs, dense. Voxel at diag/400 gives >100k tris with a huge coplanar top.
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1.0)
bmesh.ops.scale(bm, vec=(1.1, 0.6, 0.04), verts=bm.verts)
for _ in range(4):
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=3, use_grid_fill=True)
me = bpy.data.meshes.new("slab")
bm.to_mesh(me)
bm.free()
slab = bpy.data.objects.new("slab", me)
bpy.context.scene.collection.objects.link(slab)
assert om._flat_fraction(slab) > om.PLANAR_FLAT_FRAC > om._flat_fraction(cube), (om._flat_fraction(slab), om._flat_fraction(cube))  # flat top vs bumpy sphere
low = slab.copy()
low.data = slab.data.copy()
bpy.context.scene.collection.objects.link(low)
t0 = time.time()
method, why = om.reduce_mesh(low, 2000, "voxel", slab)
dt = time.time() - t0
assert method == "voxel" and om._tris(low) <= 2000 and dt < 240, (method, om._tris(low), dt)
ok(f"dense slab reduced with voxel in {dt:.0f} s to {om._tris(low)} tris")

# auto: every candidate passes its deadline -> collapse fallback with the stage in the reason.
real_voxel = om._voxel


def slow_voxel(obj: object, size: float) -> None:
    time.sleep(0.05)
    real_voxel(obj, size)


om._voxel = slow_voxel
low2 = slab.copy()
low2.data = slab.data.copy()
bpy.context.scene.collection.objects.link(low2)
method, why = om.reduce_mesh(low2, 2000, "auto", slab, candidate_s=0.01)
om._voxel = real_voxel
assert method == "collapse" and why and "StageTimeout" in why and "fell back to collapse" in why, (method, why)
assert om._tris(low2) <= 2000
ok(f"auto fell back to collapse: {why[:120]}")

# ---------------------------------------------------------------------------------------------
# 2. repack
# ---------------------------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
rep = sphere("rep", 0.1, 48, 24)  # 2208 tris, in the hero budget
rep.data.materials.append(material("rep_m", maps={"base": (2048, False), "rough": (1024, True), "metal": (512, True), "unused": (256, False)}))
extra = bpy.data.materials["rep_m"].node_tree.nodes  # the unused map node exists and feeds nothing
assert sum(1 for n in extra if n.type == "TEX_IMAGE") == 4
uv_src = om._uv_digest(rep)
res = om.optimize_to_budget([rep], budget="hero", out_dir=os.path.join(OUT, "repack"), name="rep", measure=False)
assert res["plan"] == "repack" and res["pass"], res["qa"]["failures"]
assert res["uv_digest"] == uv_src, "repack must keep the UVs byte-identical"
assert res["after"]["tris"] == res["before"]["tris"] == 2208, res["after"]
assert res["orm_packed"] == 1 and res["unused_maps_dropped"] >= 1, (res["orm_packed"], res["unused_maps_dropped"])
gj = glb_json(res["glb"])
sizes = sorted(res["qa"]["textures"])
assert all(max(int(x) for x in t.split()[-1].split("x")) <= 1024 for t in res["qa"]["textures"]), sizes
assert len(gj["images"]) <= 2, gj["images"]  # base + one ORM (rough + metal packed), nothing for the unused map
assert "metallicRoughnessTexture" in gj["materials"][0]["pbrMetallicRoughness"]
ok(f"repack keeps UVs, packs ORM, drops the unused map, textures {sizes}")
assert om._uv_digest(rep) == uv_src  # the source object is untouched
res_bake = om.optimize_to_budget([rep], budget="hero", out_dir=os.path.join(OUT, "bake"), name="repb", measure=False, plan="bake", method="collapse")
assert res_bake["plan"] == "bake"
ok("plan='bake' still bakes an in-budget model")
big = sphere("big", 0.1, 160, 80)  # 25k tris: over the 8k hero budget
big.data.materials.append(material("big_m"))
try:
    om.optimize_to_budget([big], budget="hero", out_dir=os.path.join(OUT, "r2"), name="big", plan="repack")
    raise AssertionError("plan='repack' accepted an over-budget model")
except ValueError as e:
    assert "already inside the budget" in str(e), e
for bad in ({"plan": "nope"}, {"plan": "repack", "edit_maps": lambda m: None}):
    try:
        om.optimize_to_budget([rep], budget="hero", out_dir=os.path.join(OUT, "r3"), name="x", **bad)
        raise AssertionError(f"accepted {bad}")
    except ValueError:
        pass
ok("repack refusals")

BURGER = "/tmp/benchmark/burger/dl_sketchfab_41219efc13364449ae0471c8b6418be1/scene.gltf"
if os.path.exists(BURGER):
    kitbash.clean_scene()
    objs = kitbash.import_asset(BURGER)
    kitbash.normalize(objs, target_height_m=0.12, long_axis="any")
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    src_digests = sorted(om._uv_digest(o) for o in meshes)
    t0 = time.time()
    res = om.optimize_to_budget(meshes, budget="hero", out_dir=os.path.join(OUT, "burger"), name="burger", max_tris=5000, max_materials=3, measure=False)
    assert res["plan"] == "repack", res["plan"]
    assert abs(res["after"]["tris"] - res["before"]["tris"]) == 0 and res["uv_kept"], res["after"]
    if len(meshes) == 1:
        assert res["uv_digest"] == src_digests[0]
    ok(f"real burger repacked in {time.time() - t0:.0f} s: {res['after']['tris']} tris, plan {res['plan']}, pass {res['pass']}")
else:
    print("SKIP real burger repack: /tmp/benchmark/burger download not present")

# ---------------------------------------------------------------------------------------------
# 3. keep_parts
# ---------------------------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
kitbash.clean_scene()
base = sphere("base", 0.15, 80, 40, (0, 0, 0.15))
base.data.transform(__import__("mathutils").Matrix.Translation((0, 0, 0.15 - 0.15)))  # keep the mesh around the origin
base.location = (0, 0, 0)
base.data.materials.append(material("m_base", maps={"base": (256, False)}))
shoulder = bpy.data.objects.new("shoulder", None)
bpy.context.scene.collection.objects.link(shoulder)
shoulder.parent, shoulder.location = base, (0, 0, 0.3)
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.02, radius2=0.02, depth=0.6)
bmesh.ops.translate(bm, vec=(0, 0, 0.3), verts=bm.verts)
me = bpy.data.meshes.new("arm")
bm.to_mesh(me)
bm.free()
arm = bpy.data.objects.new("arm", me)
bpy.context.scene.collection.objects.link(arm)
arm.parent, arm.location = shoulder, (0, 0, 0)
me.materials.append(material("m_arm"))
head = sphere("head", 0.12, 80, 40)
head.data.transform(__import__("mathutils").Matrix.Translation((0, 0, 0.1)))
head.parent, head.location = arm, (0, 0, 0.6)
head.data.materials.append(material("m_head", emit=2.0))
bpy.context.view_layer.update()
parts = {"base": base, "arm": arm, "head": head}
src_tris = {n: om._tris(o) for n, o in parts.items()}
assert src_tris["arm"] <= 100 and src_tris["base"] > 5000


def silhouettes(meshes: list[bpy.types.Object], bbox: tuple[object, object]) -> list[np.ndarray]:
    lo, hi = bbox
    ctr, diag = (lo + hi) / 2, (hi - lo).length
    res_px = 256
    mmpp = diag * 1.3 * 1000 / res_px
    out = []
    for view, (cu, cv) in (("side", (ctr.x, ctr.z)), ("end", (ctr.y, ctr.z))):
        fr = ref_match.Frame(res_px, res_px, mmpp, (res_px / 2 - cu * 1000 / mmpp, res_px / 2 + cv * 1000 / mmpp), view)
        out.append(ref_match.render_silhouette(meshes, fr))
    return out


def pose(spec: tuple[tuple[str, float], ...]) -> None:
    for nm, deg in spec:
        o = bpy.data.objects[nm]
        o.rotation_mode = "XYZ"  # the glTF importer leaves nodes in quaternion mode (rest rotation here is identity)
        o.rotation_euler[0] += math.radians(deg)
    bpy.context.view_layer.update()


def iou(a: np.ndarray, b: np.ndarray) -> float:
    return float((a & b).sum() / max((a | b).sum(), 1))


def posed_ious(src_meshes: list[bpy.types.Object], glb: str, spec: tuple[tuple[str, float], ...]) -> list[float]:
    """Pose two joints on the source and on the re-imported GLB (which replaces the scene); silhouette IoU per view."""
    bbox = tuple(v.copy() for v in kitbash.world_bbox(src_meshes))
    pose(spec)
    posed_src = silhouettes(src_meshes, bbox)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb)
    for nm, _ in spec:
        assert any(o.name.split(".")[0] == nm for o in bpy.data.objects), (nm, [o.name for o in bpy.data.objects])
    for o in bpy.data.objects:  # importer suffixes (.001) are tolerated: pose by base name
        o.name = o.name.split(".")[0] if o.name.split(".")[0] not in bpy.data.objects else o.name
    pose(spec)
    posed_glb = silhouettes([o for o in bpy.data.objects if o.type == "MESH"], bbox)
    return [iou(a, b) for a, b in zip(posed_src, posed_glb, strict=True)]


before_nodes = {o.name: (o.parent.name if o.parent else None, tuple(round(v, 4) for v in o.location)) for o in (base, shoulder, arm, head)}
res = om.optimize_parts(parts, budget="hero", out_dir=os.path.join(OUT, "parts"), name="artic", measure=True)
assert res["plan"] == "parts" and res["pass"], res["qa"]["failures"]
assert res["parts"]["arm"]["kept"] and res["parts"]["arm"]["tris_after"] == src_tris["arm"], res["parts"]["arm"]
assert res["parts"]["base"]["tris_after"] < 0.7 * src_tris["base"] and res["parts"]["head"]["tris_after"] < 0.7 * src_tris["head"], res["parts"]
assert res["after"]["tris"] <= 8000, res["after"]
nodes = {n["name"]: n for n in res["nodes"]}
for nm, (par, loc) in before_nodes.items():
    assert nm in nodes and nodes[nm]["parent"] == par, (nm, nodes.get(nm), par)
    got = tuple(round(v, 3) for v in nodes[nm]["translation"])
    # glTF is Y-up: (x, y, z) Blender -> (x, z, -y)
    want = (round(loc[0], 3), round(loc[2], 3), round(-loc[1], 3))
    assert max(abs(a - b) for a, b in zip(got, want, strict=True)) < 0.002, (nm, got, want)
assert before_nodes == {o.name: (o.parent.name if o.parent else None, tuple(round(v, 4) for v in o.location)) for o in (base, shoulder, arm, head)}, "sources changed"
assert "KHR_materials_emissive_strength" in json.dumps(glb_json(res["glb"])), "emission lost"
assert "KHR_mesh_quantization" not in json.dumps(glb_json(res["glb"])), "leaf nodes must not be quantized"
ok(f"keep_parts: tree, joint translations, thin arm kept ({res['parts']['arm']['tris_after']} tris), emission, IoU {res['silhouette_iou']}")

# a lost part or parent fails the QA (expect-nodes) instead of passing silently
import subprocess  # noqa: E402

bad = subprocess.run(["node", os.path.join(HERE, "qa_glb.mjs"), res["glb"], "--no-ground", "--expect-nodes", "arm:base,wrist"], capture_output=True, text=True, cwd=REPO, check=False)
assert bad.returncode == 1 and "has parent shoulder, expected base" in bad.stdout and "wrist is missing" in bad.stdout, bad.stdout[-400:]
ok("qa_glb --expect-nodes fails on a wrong parent and a missing part")

# pose test: rotate two joints on the source and on the re-imported GLB; the silhouettes must agree
ious = posed_ious([base, arm, head], res["glb"], (("shoulder", 40), ("arm", -35)))
assert min(ious) > 0.93, ious
ok(f"posed GLB silhouettes match the posed source (IoU {[round(i, 3) for i in ious]})")

LAMP_SRC = "/tmp/benchmark/lamp/dl_b/scene.gltf"
if os.path.exists(LAMP_SRC):
    sys.path.insert(0, os.path.join(REPO, "art", "benchmark", "lamp"))
    import build as lamp_build  # noqa: E402

    lamp = lamp_build.build(LAMP_SRC)
    lparts = {o.name: o for o in lamp.parts}
    lres = om.optimize_parts(lparts, budget="large", out_dir=os.path.join(OUT, "lamp"), name="lamp", measure=False, max_materials=3)
    names = {n["name"] for n in lres["nodes"]}
    assert set(lparts) <= names and lres["pass"], (sorted(names), lres["qa"]["failures"])
    parents = {n["name"]: n["parent"] for n in lres["nodes"]}
    assert parents["bulb"] == "head" and parents["head"] == "upper_arm" and parents["upper_arm"] == "lower_arm", parents
    lious = posed_ious(lamp.parts, lres["glb"], (("lower_arm", -30), ("upper_arm", 30)))
    assert min(lious) > 0.93, lious
    ok(f"real lamp: {len(lres['nodes'])} nodes, {lres['after']['tris']} tris, tree kept, posed IoU {[round(i, 3) for i in lious]}")
else:
    print("SKIP real lamp keep_parts: /tmp/benchmark/lamp/dl_b not present")

# ---------------------------------------------------------------------------------------------
# 4. edit_maps and emission through the bake
# ---------------------------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
glow = sphere("glow", 0.1, 96, 48)
glow.data.materials.append(material("glow_m", emit=3.0))
seen: dict[str, tuple[int, ...]] = {}


def edit(maps: dict[str, np.ndarray]) -> None:
    seen.update({k: tuple(v.shape) for k, v in maps.items()})
    maps["orm"][..., 1] = 0.2  # roughness


res = om.optimize_to_budget([glow], budget="small", out_dir=os.path.join(OUT, "edit"), name="glow", atlas=128, max_tris=600, measure=False,
                            plan="bake", method="collapse", edit_maps=edit)
assert res["plan"] == "bake" and {"base", "normal", "orm", "emit"} <= set(seen), seen
orm_png = bpy.data.images.load(os.path.join(OUT, "edit", "glow_orm.png"))
orm_png.colorspace_settings.name = "Non-Color"
px = np.empty(orm_png.size[0] * orm_png.size[1] * 4, dtype=np.float32)
orm_png.pixels.foreach_get(px)
assert abs(float(px.reshape(-1, 4)[:, 1].mean()) - 0.2) < 0.01, "edit_maps change did not reach the written ORM"
ok("edit_maps edits reach the written ORM map")
gj = glb_json(res["glb"])
mat0 = gj["materials"][0]
assert "emissiveTexture" in mat0 and abs(mat0.get("extensions", {}).get("KHR_materials_emissive_strength", {}).get("emissiveStrength", 0) - 3.0) < 1e-3, mat0
assert res["bake_stats"]["emit_strength"] == 3.0
ok("emission strength 3 survives the bake as KHR_materials_emissive_strength with an emissive map")

# ---------------------------------------------------------------------------------------------
# 5. studio scale
# ---------------------------------------------------------------------------------------------
sc = bpy.context.scene


def bg_strength(w: bpy.types.World) -> float:
    return float(next(n for n in w.node_tree.nodes if n.type == "BACKGROUND").inputs["Strength"].default_value)


full = bg_strength(lookdev.studio(sc, "product", strength=0.9))
small = bg_strength(lookdev.studio(sc, "product", strength=0.9, object_size_m=0.12))
big_obj = bg_strength(lookdev.studio(sc, "product", strength=0.9, object_size_m=2.0))
assert small < 0.65 * full and abs(big_obj - full) < 1e-6, (full, small, big_obj)
sz = lookdev.size_scale(0.12)
assert abs(sz["light_distance_m"] - 0.36) < 1e-9 and sz["light_energy"] < 0.02
try:
    lookdev.studio(sc, "product", object_size_m=0)
    raise AssertionError("size 0 accepted")
except ValueError:
    pass
ok("lookdev.studio scales exposure and light distance with the object size")

print("OPTIMIZE GAPS SELFTEST PASS")
