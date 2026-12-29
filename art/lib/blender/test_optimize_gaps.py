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
  6. review fixes: stale watchdog limit, ORM repack (existing AO node, sRGB-labeled maps), optimize_parts names and keep_work, keep_parts
     max_input_tris, the auto collapse fallback, and arm_hard_timeout exiting 124 inside a long operator.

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
    """Print one PASS line."""
    print("PASS", msg, flush=True)


def glb_json(path: str) -> dict:
    """Parse the JSON chunk of a GLB."""
    b = open(path, "rb").read()
    n = struct.unpack_from("<I", b, 12)[0]
    return json.loads(b[20 : 20 + n])


def sphere(name: str, radius: float, seg: int, rings: int, loc: tuple[float, float, float] = (0, 0, 0)) -> bpy.types.Object:
    """UV sphere named and mesh-named `name` at `loc`."""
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
    """Stand-in for optimize_model._voxel that sleeps first so the candidate deadline fires."""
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
    """Side and end silhouettes of `meshes`, framed on a fixed bbox so two models are comparable."""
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
    """Rotate the named objects about X by the given degrees (Euler mode) and refresh the depsgraph."""
    for nm, deg in spec:
        o = bpy.data.objects[nm]
        o.rotation_mode = "XYZ"  # the glTF importer leaves nodes in quaternion mode (rest rotation here is identity)
        o.rotation_euler[0] += math.radians(deg)
    bpy.context.view_layer.update()


def iou(a: np.ndarray, b: np.ndarray) -> float:
    """Intersection over union of two boolean masks."""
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
assert res["after"]["tris"] <= 16000, res["after"]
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
    """edit_maps hook: record the map shapes it is given and force roughness to 0.2 in the ORM."""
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
    """World Background strength of a lookdev world."""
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

# ---------------------------------------------------------------------------------------------
# 6. review fixes: stale watchdog, ORM repack (existing AO node, colorspace), parts names, keep_parts cap, auto fallback, hard timeout
# ---------------------------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)

# 6a. a deadline left armed by an earlier call must not fire in the kept-group decimation or at entry
kg = sphere("kg_opaque", 0.1, 64, 32)
kg.data.materials.append(material("kg_m", maps={"base": (128, False)}))
kglass = sphere("kg_glass", 0.05, 64, 32, loc=(0.3, 0, 0))
gm = bpy.data.materials.new("kg_glass_m")
gm.use_nodes = True
gm.node_tree.nodes["Principled BSDF"].inputs["Transmission Weight"].default_value = 1.0
kglass.data.materials.append(gm)
real_prepare = om._prepare


def stale_prepare(*a, **kw):  # arm a tiny limit right before the kept-group stage
    r = real_prepare(*a, **kw)
    om._WD.start("stale", 0.001)
    time.sleep(0.02)
    return r


om._prepare = stale_prepare
try:
    """Wrap _prepare and then arm a tiny watchdog limit, simulating a deadline left over from an earlier call."""
    om._WD.start("stale-entry", 0.001)
    time.sleep(0.02)
    res = om.optimize_to_budget([kg, kglass], budget="small", out_dir=os.path.join(OUT, "kept"), name="kept", atlas=128, max_tris=600,
                                measure=False, plan="bake", method="collapse")
finally:
    om._prepare = real_prepare
assert res["plan"] == "bake", res["plan"]
ok("a stale watchdog limit does not raise StageTimeout in the kept-group decimation or at entry")

# 6b. ORM repack keeps AO when the material already has a glTF Material Output node; mislabeled sRGB maps stay non-black
bpy.ops.wm.read_factory_settings(use_empty=True)
ball = sphere("orm_ball", 0.1, 32, 16)
mat = material("orm_m", maps={"rough": (64, False), "metal": (64, False)})  # data maps wrongly labeled sRGB
ao_img = bpy.data.images.new("orm_ao", 64, 64, alpha=False)
kitbash.set_image_pixels(ao_img, np.full((64, 64, 4), 0.7, dtype=np.float32), "Non-Color")
grp = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
grp.interface.new_socket("Occlusion", socket_type="NodeSocketFloat", in_out="INPUT")
gn = mat.node_tree.nodes.new("ShaderNodeGroup")
gn.node_tree = grp
aot = mat.node_tree.nodes.new("ShaderNodeTexImage")
aot.image = ao_img
mat.node_tree.links.new(aot.outputs["Color"], gn.inputs["Occlusion"])
ball.data.materials.append(mat)
om._shrink_images(mat, 32, {})
assert om._pack_orm(mat)
groups = [n for n in mat.node_tree.nodes if n.type == "GROUP" and "Occlusion" in n.inputs]
assert len(groups) == 1 and groups[0].inputs["Occlusion"].is_linked, [(g.name, g.inputs["Occlusion"].is_linked) for g in groups]
orm = next(n.image for n in mat.node_tree.nodes if n.type == "TEX_IMAGE" and n.image.name.endswith("_orm"))
opx = np.empty(orm.size[0] * orm.size[1] * 4, dtype=np.float32)
orm.pixels.foreach_get(opx)
opx = opx.reshape(-1, 4)
assert abs(float(opx[:, 0].mean()) - 0.7) < 0.02, f"AO {opx[:, 0].mean()}"
assert abs(float(opx[:, 1].mean()) - 0.5) < 0.06, f"roughness {opx[:, 1].mean()} (sRGB-labeled map zeroed or decoded?)"
assert abs(float(opx[:, 2].mean()) - 0.25) < 0.06, f"metal {opx[:, 2].mean()}"
glb6 = os.path.join(OUT, "orm_ao.glb")
bpy.ops.export_scene.gltf(filepath=glb6, export_format="GLB", use_selection=False)
m6 = glb_json(glb6)["materials"][0]
assert "occlusionTexture" in m6 and "metallicRoughnessTexture" in m6["pbrMetallicRoughness"], m6
ok("_pack_orm reuses the glTF Material Output node (AO exported) and keeps sRGB-labeled maps non-black")

# 6c. optimize_parts: names glTF sanitizes, kept work copies do not rename the sources, keep_parts honors max_input_tris
bpy.ops.wm.read_factory_settings(use_empty=True)
p1 = sphere("srcA", 0.1, 24, 12)
p2 = sphere("srcB", 0.05, 24, 12, loc=(0.0, 0.0, 0.2))
p3 = sphere("srcC", 0.03, 24, 12, loc=(0.0, 0.0, 0.3))
for ch, par in ((p2, p1), (p3, p2)):
    ch.parent = par
    ch.matrix_parent_inverse = par.matrix_world.inverted()
for o in (p1, p2, p3):
    o.data.materials.append(material(f"m_{o.name}"))
odd = {"arm.L": p1, "upper arm": p2, "Cube.001": p3}
pres = om.optimize_parts(odd, budget="small", out_dir=os.path.join(OUT, "odd"), name="odd", measure=False, keep_work=True, max_materials=4)
assert pres["pass"], pres["qa"]["failures"]
assert (p1.name, p2.name, p3.name) == ("srcA", "srcB", "srcC"), (p1.name, p2.name, p3.name)
try:
    om.optimize_to_budget([p1, p2, p3], budget="small", out_dir=os.path.join(OUT, "odd2"), name="odd2", keep_parts=True, max_input_tris=10)
    raise AssertionError("keep_parts ignored max_input_tris")
except ValueError as e:
    assert "max_input_tris" in str(e), e
ok("optimize_parts: names with '.', ' ' pass QA, sources keep their names under keep_work, keep_parts honors max_input_tris")

# 6d. auto with every candidate failing falls back to collapse without orphaning a mesh
bpy.ops.wm.read_factory_settings(use_empty=True)
au = sphere("au", 0.1, 48, 24)
orig_reduce = om.reduce_mesh
meshes_before = {m.name for m in bpy.data.meshes}


def flaky(obj, target, method, *a, **kw):
    """Stand-in for reduce_mesh that fails every method except collapse."""
    if method != "collapse":
        raise RuntimeError("forced candidate failure")
    return orig_reduce(obj, target, method, *a, **kw)


om.reduce_mesh = flaky
try:
    picked, why = om._auto(au, 400, au, planar_deg=None, time_budget_s=None, candidate_s=None)
finally:
    om.reduce_mesh = orig_reduce
assert picked == "collapse" and why, (picked, why)
orphans = [m.name for m in bpy.data.meshes if m.users == 0]
assert not orphans and {m.name for m in bpy.data.meshes} == meshes_before, (orphans, [m.name for m in bpy.data.meshes])
ok("_auto collapse fallback leaves no orphan mesh")

# 6e. the hard-timeout timer exits 124 even while a long bpy.ops call runs (the GIL is released inside operators)
probe = (
    "import sys, bpy\n"
    f"sys.path.insert(0, {HERE!r})\n"
    "import optimize_model as om\n"
    "bpy.ops.wm.read_factory_settings(use_empty=True)\n"
    "bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32)\n"
    "om._WD.start('probe', None)\n"
    "om.arm_hard_timeout(3)\n"
    "m = bpy.context.active_object.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 7\n"
    "bpy.ops.object.modifier_apply(modifier='s')\n"
    "print('FINISHED-NORMALLY')\n"
)
wd = subprocess.run(["blender", "--background", "--factory-startup", "--python-expr", probe], capture_output=True, text=True, timeout=300, check=False)
assert wd.returncode == 124 and "WATCHDOG" in wd.stdout and "FINISHED-NORMALLY" not in wd.stdout, (wd.returncode, wd.stdout[-400:])
ok("arm_hard_timeout exits 124 during a long bpy.ops call")

print("OPTIMIZE GAPS SELFTEST PASS")
