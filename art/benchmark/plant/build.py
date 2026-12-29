"""Benchmark: potted rubber plant (leaf cards, glazed pot, soil, saucer), DOWNLOADED then adapted.

Sources (all fetched through art/lib/blender/acquire.py, never committed):
  plant  "Rubber Plant (fig)" by jamieirvin, Sketchfab fc83523315714f8d96534bfaa4e15af1, CC-BY 4.0
         https://sketchfab.com/3d-models/rubber-plant-fig-fc83523315714f8d96534bfaa4e15af1
         (48,956-tri photoscan: leaves, stem, woven basket; one 4096 px chart atlas).
         Only the foliage above the basket rim is used, rebuilt as alpha-cut cards baked from the scan.
  pot    "Potted Plant 04" by James Ray Cock, Poly Haven potted_plant_04, CC0 (pot and dirt meshes only;
         the glaze is the repo recipe ceramic_liquid.make_ceramic_material, the saucer is a lathe).
Fetch:
  bash scripts/with-env.sh python3 -I art/lib/blender/acquire.py fetch sketchfab:fc83523315714f8d96534bfaa4e15af1 /tmp/benchmark/plant/rubberfig
  python3 -I art/lib/blender/acquire.py fetch polyhaven:potted_plant_04 /tmp/benchmark/plant/potted_plant_04 1k gltf

Run (from scratch every time, Z up, origin at the saucer base, front -Y):
  nice -n 19 timeout 900 blender --background --factory-startup --python-exit-code 1 \
      --python art/benchmark/plant/build.py -- /tmp/benchmark/plant [draft]
Writes <out>/work/plant_{lod0,lod1,dark_lod0}.glb (raw; ship.py optimizes, runs qa_glb and renders).

Pipeline: stem faces are told from leaf faces by atlas color; leaf faces are k-means clustered into one card per
leaf (curved height-field grid); cards are joined, packed and baked from the scan with base-color passes (a white
pass gives the alpha mask); foliage_cards.bleed_edges fills the edges; pot, soil and saucer go through
optimize_model.optimize_to_budget; LOD1 uses foliage_cards.make_far_lod; the dark variant uses recolor_cards.
"""

from __future__ import annotations

import json
import math
import os
import sys
from typing import Any

import bmesh
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "lib", "blender"))

import bake_pipeline  # noqa: E402
import foliage_cards  # noqa: E402
import kitbash  # noqa: E402
import optimize_model  # noqa: E402
from export_pipeline import export_glb  # noqa: E402
from recipes.ceramic_liquid import make_ceramic_material  # noqa: E402

# Source-plant height (m) of the woven basket rim; all faces below it are dropped.
CUT_Z = 0.27  # m in the source: the woven basket rim; faces below are dropped
LEAF_K = 1.17  # source plant is 0.99 m; foliage scaled so soil top + foliage = 1.2 m
POT_SCALE = 1.8  # Poly Haven pot is 0.168 m wide -> 0.30 m
# Number of k-means leaf clusters, so the plant gets one card per leaf.
N_LEAVES = 16
GRID = (8, 4)  # quads along / across a card
# Leaf atlas size in pixels (square).
ATLAS = 1024
# Alpha threshold of the MASK leaf material; also the bleed threshold.
ALPHA_CUT = 0.5
# Pot glaze color, hex without #.
GLAZE = "2f6b66"


def _arg(i: int, default: str) -> str:
    """Positional command-line argument after `--`, else default."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    return argv[i] if len(argv) > i else default


def tris(o: Any) -> int:
    """Triangle count of a mesh object."""
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def _face_arrays(o: Any) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Face centers (n,3), UV centers (n,2) and vertex indices (n,3) of a triangulated mesh."""
    me = o.data
    nv, nf = len(me.vertices), len(me.polygons)
    co = np.empty(nv * 3, dtype=np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    idx = np.empty(nf * 3, dtype=np.int32)
    me.polygons.foreach_get("vertices", idx)  # raises if a polygon is not a triangle
    idx = idx.reshape(-1, 3)
    uv = np.empty(len(me.loops) * 2, dtype=np.float32)
    me.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)[: nf * 3].reshape(nf, 3, 2).mean(axis=1)
    return co[idx].mean(axis=1), uv, idx


def _stem_mask(plant: Any, uv: np.ndarray) -> np.ndarray:
    """True for faces whose atlas color is dark brown (stem and petioles), by sampling a 1k copy of the atlas."""
    img = plant.data.materials[0].node_tree.nodes["Principled BSDF"].inputs["Base Color"].links[0].from_node.image
    small = img.copy()
    small.scale(1024, 1024)
    px = np.empty(1024 * 1024 * 4, dtype=np.float32)
    small.pixels.foreach_get(px)
    bpy.data.images.remove(small)
    px = px.reshape(1024, 1024, 4)[..., :3]
    ix = np.clip((uv[:, 0] % 1.0 * 1023).astype(int), 0, 1023)
    iy = np.clip((uv[:, 1] % 1.0 * 1023).astype(int), 0, 1023)
    c = px[iy, ix]
    hsv = kitbash._rgb_to_hsv(np.clip(c, 0, 1) ** (1 / 2.2))
    return (hsv[:, 0] < 0.11) & (hsv[:, 1] > 0.35) & (hsv[:, 2] < 0.45)


def _mesh_from(name: str, verts: np.ndarray, faces: np.ndarray, uvs: np.ndarray | None = None, mat: Any = None) -> Any:
    """Create a mesh object from numpy verts and faces, with optional UVs and a material."""
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts.tolist(), [], faces.tolist())
    if uvs is not None:
        lay = me.uv_layers.new(name="UVMap")
        lay.data.foreach_set("uv", uvs.astype(np.float32).ravel())
    if mat is not None:
        me.materials.append(mat)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def kmeans(pts: np.ndarray, k: int, iters: int = 25) -> np.ndarray:
    """Labels from k-means with farthest-point seeds (deterministic)."""
    seeds = [int(np.argmax(pts[:, 2]))]
    d = np.linalg.norm(pts - pts[seeds[0]], axis=1)
    for _ in range(k - 1):
        j = int(np.argmax(d))
        seeds.append(j)
        d = np.minimum(d, np.linalg.norm(pts - pts[j], axis=1))
    cen = pts[seeds].copy()
    lab = np.zeros(len(pts), dtype=int)
    for _ in range(iters):
        lab = np.argmin(((pts[:, None, :] - cen[None]) ** 2).sum(-1), axis=1)
        for c in range(k):
            if (lab == c).any():
                cen[c] = pts[lab == c].mean(axis=0)
    return lab


def build_card(name: str, pts: np.ndarray, nu: int, nv: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """One curved grid card over the leaf points: PCA frame, 1..99 percent extents, height from the nearest scan points."""
    ctr = pts.mean(axis=0)
    _, _, vt = np.linalg.svd(pts - ctr, full_matrices=False)
    u_ax, v_ax, n_ax = vt[0], vt[1], np.cross(vt[0], vt[1])
    q = (pts - ctr) @ np.stack([u_ax, v_ax, n_ax], axis=1)
    lo, hi = np.percentile(q[:, :2], 1.0, axis=0), np.percentile(q[:, :2], 99.0, axis=0)
    pad = 0.03 * (hi - lo)
    lo, hi = lo - pad, hi + pad
    us, vs = np.linspace(lo[0], hi[0], nu + 1), np.linspace(lo[1], hi[1], nv + 1)
    verts, uvs = [], []
    for j, v in enumerate(vs):
        for i, u in enumerate(us):
            d = ((q[:, 0] - u) ** 2 + (q[:, 1] - v) ** 2)
            near = np.argsort(d)[:24]
            h = float(q[near, 2].mean())
            verts.append(ctr + u_ax * u + v_ax * v + n_ax * h)
            uvs.append((i / nu, j / nv))
    faces = []
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            faces += [(a, a + 1, a + nu + 2), (a, a + nu + 2, a + nu + 1)]
    uv_loops = np.array([uvs[v] for f in faces for v in f])
    return np.array(verts), np.array(faces), uv_loops


def pack_uvs(ob: Any) -> None:
    """Pack the per-card islands into the 0..1 square without rotating (keeps leaf tips upright in the atlas)."""
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=0.012, rotate=False)
    bpy.ops.object.mode_set(mode="OBJECT")


def make_cards(foliage: Any, out: str) -> tuple[Any, Any, dict[str, Any]]:
    """Returns (stem tube, joined card object with its MASK material, stats). `foliage` is in final meters."""
    cen, uv, idx = _face_arrays(foliage)
    stem = _stem_mask(foliage, uv)
    leaf_faces = ~stem & (cen[:, 2] > CUT_Z * LEAF_K + 0.05)
    lab = kmeans(cen[leaf_faces], N_LEAVES)
    co = np.empty(len(foliage.data.vertices) * 3, dtype=np.float32)
    foliage.data.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    fi = np.where(leaf_faces)[0]
    all_v, all_f, all_uv = [], [], []
    frames: list[Any] = []
    for c in range(N_LEAVES):
        sel = idx[fi[lab == c]]
        if len(sel) < 150:
            continue
        pts = co[np.unique(sel)]
        v, f, u = build_card(f"card{c}", pts, *GRID)
        frames.append((pts.tolist()))
        all_f.append(f + sum(len(x) for x in all_v))
        all_v.append(v)
        all_uv.append(u)
    verts, faces, uvs = np.concatenate(all_v), np.concatenate(all_f), np.concatenate(all_uv)
    cards = _mesh_from("plant_cards", verts, faces, uvs)
    pack_uvs(cards)
    cards["lod1_frames"] = json.dumps(frames)
    for p in cards.data.polygons:
        p.use_smooth = True  # flat shading shows every triangle of the curved cards
    # stem: a tapered tube through z-binned centroids of the stem-colored faces
    sc = cen[stem]
    zb = np.linspace(sc[:, 2].min(), sc[:, 2].max(), 14)
    line = []
    zb = np.linspace(sc[:, 2].min(), sc[:, 2].max(), 12)
    for a, b in zip(zb[:-1], zb[1:], strict=True):
        m = (sc[:, 2] >= a) & (sc[:, 2] <= b)
        if m.sum() >= 1:
            line.append(np.median(sc[m], axis=0))
    line = [np.array([0.0, 0.0, sc[:, 2].min() - 0.03])] + line  # root in the soil, on the pot axis
    for _ in range(4):  # smooth the polyline so a stray petiole cluster cannot kink the stem
        line = [line[0]] + [0.25 * line[i - 1] + 0.5 * line[i] + 0.25 * line[i + 1] for i in range(1, len(line) - 1)] + [line[-1]]
    stats = {"cards": len(all_v), "stem_faces": int(stem.sum()), "stem_pts": len(line), "leaf_faces": int(leaf_faces.sum())}
    return line, cards, stats


def lod1_cards(cards: Any, frames: list[Any]) -> Any:
    """Coarse copy of the cards (a 4x2 grid each) that reuses each card's packed atlas rectangle, so it shares the leaf material."""
    n_loops = GRID[0] * GRID[1] * 2 * 3
    uv = np.empty(len(cards.data.loops) * 2, dtype=np.float32)
    cards.data.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    verts, faces, uvs = [], [], []
    for k, pts in enumerate(frames):
        rect = uv[k * n_loops : (k + 1) * n_loops]
        lo, hi = rect.min(axis=0), rect.max(axis=0)
        v, f, u = build_card(f"lod1_{k}", np.array(pts), GRID[0] // 2, GRID[1] // 2)
        faces.append(f + sum(len(x) for x in verts))
        verts.append(v)
        uvs.append(lo + u * (hi - lo))
    ob = _mesh_from("plant_cards_lod1", np.concatenate(verts), np.concatenate(faces), np.concatenate(uvs), cards.data.materials[0])
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def stem_tube(line: list[np.ndarray], sides: int, name: str, r0: float = 0.011, r1: float = 0.005) -> Any:
    """Tapered tube along a polyline (no caps at the top: the cards hide it, the soil hides the bottom)."""
    verts, faces = [], []
    for k, p in enumerate(line):
        t = k / max(len(line) - 1, 1)
        r = r0 + (r1 - r0) * t
        for s in range(sides):
            a = 2 * math.pi * s / sides
            verts.append(p + np.array([math.cos(a) * r, math.sin(a) * r, 0.0]))
    for k in range(len(line) - 1):
        for s in range(sides):
            a, b = k * sides + s, k * sides + (s + 1) % sides
            faces += [(a, b, b + sides), (a, b + sides, a + sides)]
    m = bpy.data.materials.new("stem")
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.09, 0.055, 0.03, 1)
    bsdf.inputs["Roughness"].default_value = 0.6
    ob = _mesh_from(name, np.array(verts), np.array(faces), None, m)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def card_material(name: str, image: Any) -> Any:
    """Principled leaf material: alpha MASK (GREATER_THAN node, exported as alphaMode MASK), double sided."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    gt = nt.nodes.new("ShaderNodeMath")
    gt.operation = "GREATER_THAN"
    gt.inputs[1].default_value = ALPHA_CUT
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], gt.inputs[0])
    nt.links.new(gt.outputs["Value"], bsdf.inputs["Alpha"])
    bsdf.inputs["Roughness"].default_value = 0.42
    bsdf.inputs["Specular IOR Level"].default_value = 0.5
    m.use_backface_culling = False
    return m


def bake_cards(cards: Any, high: Any, out: str, reuse: bool = False) -> Any:
    """Base color from the scan plus an alpha mask (white-material pass: hit = 1, miss = 0), edges bled.

    ``reuse`` (iteration only, never for the final build) loads the atlas of the previous run.
    """
    path = os.path.join(out, "leaf_atlas.png")
    if reuse and os.path.exists(path):
        loaded = bpy.data.images.load(path)
        loaded.colorspace_settings.name = "sRGB"
        loaded.alpha_mode = "STRAIGHT"
        loaded.pack()
        return card_material("leaf_cards", loaded)
    for o in (cards, high):
        o.select_set(False)
    diag = 0.9
    kw = {"extrusion": 0.025, "max_ray_distance": 0.07, "margin": 0, "warn_ray_miss": False}
    res = bake_pipeline.bake_high_to_low([high], cards, ATLAS, out, maps=("base",), name="leaf_col", **kw)
    white = high.copy()
    white.data = high.data.copy()
    white.data.materials.clear()
    wm = bpy.data.materials.new("white")
    wm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1, 1, 1, 1)
    white.data.materials.append(wm)
    bpy.context.scene.collection.objects.link(white)
    cards.data.materials.clear()
    res2 = bake_pipeline.bake_high_to_low([white], cards, ATLAS, out, maps=("base",), name="leaf_mask", **kw)
    bpy.data.objects.remove(white, do_unlink=True)
    del diag
    col = bpy.data.images.load(res["paths"]["base"])
    col.colorspace_settings.name = "Non-Color"  # raw encoded numbers in, raw out
    mk = bpy.data.images.load(res2["paths"]["base"])
    mk.colorspace_settings.name = "Non-Color"
    a = np.empty(ATLAS * ATLAS * 4, dtype=np.float32)
    mk.pixels.foreach_get(a)
    c = np.empty_like(a)
    col.pixels.foreach_get(c)
    c = c.reshape(-1, 4)
    hit = (a.reshape(-1, 4)[:, 0] > 0.5).reshape(ATLAS, ATLAS)
    for _ in range(2):  # erode 2 px: texels on the ray-cage border are mixed with the black miss color
        hit = hit & np.roll(hit, 1, 0) & np.roll(hit, -1, 0) & np.roll(hit, 1, 1) & np.roll(hit, -1, 1)
    c[:, 3] = hit.ravel().astype(np.float32)
    img = bpy.data.images.new("leaf_atlas", ATLAS, ATLAS, alpha=True)
    img.colorspace_settings.name = "Non-Color"
    img.alpha_mode = "STRAIGHT"
    img.pixels.foreach_set(c.ravel())
    filled = foliage_cards.bleed_edges(img, ALPHA_CUT, 24)
    print("BLEED_FILLED", filled, "alpha_cover", float(c[:, 3].mean()))
    path = os.path.join(out, "leaf_atlas.png")
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    loaded = bpy.data.images.load(path)
    loaded.colorspace_settings.name = "sRGB"
    loaded.alpha_mode = "STRAIGHT"
    loaded.pack()
    return card_material("leaf_cards", loaded)


def shrink(ob: Any, target: int) -> None:
    """Planar dissolve then collapse, repeated, until ``ob`` is at most ``target`` tris or stops shrinking."""
    for ang in (0.2, 0.4, 0.7, 1.0):
        if tris(ob) <= target:
            return
        d = ob.modifiers.new("dissolve", "DECIMATE")
        d.decimate_type, d.angle_limit, d.delimit = "DISSOLVE", ang, {"MATERIAL"}
        with bpy.context.temp_override(object=ob, active_object=ob):
            bpy.ops.object.modifier_apply(modifier=d.name)
        n = tris(ob)
        if n > target:
            c = ob.modifiers.new("collapse", "DECIMATE")
            c.ratio, c.use_collapse_triangulate = max(target / n, 0.01), True
            with bpy.context.temp_override(object=ob, active_object=ob):
                bpy.ops.object.modifier_apply(modifier=c.name)
    print("SHRINK_FINAL", ob.name, tris(ob))


def lathe(name: str, profile: list[tuple[float, float]], seg: int = 32) -> Any:
    """Revolve an (radius, z) profile around Z into a vase-like mesh with seg segments."""
    bm = bmesh.new()
    pts = [bm.verts.new((r, 0, z)) for r, z in profile]
    for a, b in zip(pts[:-1], pts[1:], strict=True):
        bm.edges.new((a, b))
    bmesh.ops.spin(bm, geom=list(bm.verts) + list(bm.edges), cent=(0, 0, 0), axis=(0, 0, 1), angle=2 * math.pi, steps=seg)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def main() -> None:
    """Build the plant LODs, bake textures and write the raw GLBs under <root>/work."""
    root = _arg(0, "/tmp/benchmark/plant")
    out = os.path.join(root, "work")
    os.makedirs(out, exist_ok=True)
    kitbash.clean_scene()
    stats: dict[str, Any] = {}
    # ---- plant scan: keep foliage above the basket rim, scale, center the stem base
    fig = kitbash.import_asset(os.path.join(root, "rubberfig", "scene.gltf"))
    kitbash.normalize(fig)
    plant = next(o for o in bpy.data.objects if o.type == "MESH" and "Plant" in o.name)
    for o in [o for o in bpy.data.objects if o is not plant]:
        bpy.data.objects.remove(o, do_unlink=True)
    bm = bmesh.new()
    bm.from_mesh(plant.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < CUT_Z], context="FACES")
    bm.to_mesh(plant.data)
    bm.free()
    stats["foliage_src_tris"] = tris(plant)
    lowband = [v.co for v in plant.data.vertices if CUT_Z < v.co.z < CUT_Z + 0.03]
    base = np.mean([[v.x, v.y] for v in lowband], axis=0)
    soil_z = 0.27  # soil top in the final pot, m (set from the pot below)
    # ---- pot, dirt from Poly Haven
    ph = kitbash.import_asset(os.path.join(root, "potted_plant_04", "potted_plant_04_1k.gltf"))
    kitbash.normalize(ph)
    pot_src = next(o for o in ph if o.name.endswith("_pot"))
    dirt_src = next(o for o in ph if o.name.endswith("_dirt"))
    for o in [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("potted_plant_04") and o not in (pot_src, dirt_src)]:
        bpy.data.objects.remove(o, do_unlink=True)
    for o in (pot_src, dirt_src):
        o.data.transform(__import__("mathutils").Matrix.Scale(POT_SCALE, 4))
    bpy.context.view_layer.update()
    sau_h = 0.012
    for o in (pot_src, dirt_src):
        o.data.transform(__import__("mathutils").Matrix.Translation((0, 0, sau_h)))
    soil_z = 0.272  # m: about 2 cm under the pot rim
    bpy.data.objects.remove(dirt_src, do_unlink=True)  # the Poly Haven dirt is pebbly scan clutter; the soil is rebuilt below
    stats["soil_top_z"] = round(soil_z, 4)
    stats["pot_dims"] = [round(x, 3) for x in pot_src.dimensions]
    # foliage into final frame: stem base at x=y=0, source z CUT_Z at soil top minus 3 cm (stem root hides in the soil)
    from mathutils import Matrix

    plant.data.transform(Matrix.Translation((-base[0], -base[1], -CUT_Z)))
    plant.data.transform(Matrix.Scale(LEAF_K, 4))
    plant.data.transform(Matrix.Translation((0, 0, soil_z - 0.03)))
    # ---- glaze, saucer
    glaze = make_ceramic_material(GLAZE, seed=3, speckle=0.15)
    pot_src.data.materials.clear()
    pot_src.data.materials.append(glaze)
    pr = max(abs(v.co.x) for v in pot_src.data.vertices)
    saucer = lathe("saucer", [(0.0, 0.0), (pr * 0.95, 0.0), (pr * 1.12, 0.004), (pr * 1.22, sau_h), (pr * 1.15, sau_h), (pr * 0.98, 0.006), (0.0, 0.006)])
    saucer.data.materials.append(glaze)
    # soil: dark by tint, a copy of the Poly Haven material so the dirt keeps its own texture
    rim = [v.co for v in pot_src.data.vertices if soil_z - 0.02 < v.co.z < soil_z + 0.005]
    soil_r = 0.8 * max(math.hypot(v.x, v.y) for v in rim)
    rng = np.random.default_rng(4)
    soil = lathe("soil", [(0.0, soil_z), (soil_r * 0.5, soil_z), (soil_r * 0.8, soil_z - 0.004), (soil_r, soil_z - 0.012), (soil_r, soil_z - 0.03), (0.0, soil_z - 0.03)], seg=28)
    for v in soil.data.vertices:  # small clumps on the top face only
        if v.co.z > soil_z - 0.005:
            v.co.z += float(rng.uniform(-0.004, 0.006))
    sm = bpy.data.materials.new("soil")
    sb = sm.node_tree.nodes["Principled BSDF"]
    sb.inputs["Base Color"].default_value = (0.045, 0.03, 0.02, 1)
    sb.inputs["Roughness"].default_value = 0.95
    soil.data.materials.append(sm)
    # ---- cards
    line, cards, cstats = make_cards(plant, out)
    stats.update(cstats)
    stats["card_tris"] = tris(cards)
    atlas_mat = bake_cards(cards, plant, out, _arg(1, "") == "reuse")
    cards.data.materials.clear()
    cards.data.materials.append(atlas_mat)
    stem = stem_tube(line, 8, "plant_stem")
    stats["stem_tris"] = tris(stem)
    # ---- opaque group through the optimizer
    res = optimize_model.optimize_to_budget(
        [pot_src, soil, saucer], budget="hero", max_tris=4500, out_dir=os.path.join(out, "opaque"), name="plant_base",
        method=_arg(2, "scan"), measure=False, keep_work=True,
    )
    print("OPAQUE", json.dumps({k: res.get(k) for k in ("method_used", "fallback_reason", "pass", "after", "bake_seconds")}, default=str))
    base_low = bpy.data.objects["plant_base_low"]
    stats["base_tris"] = tris(base_low)
    # ---- far LOD, dark variant
    cards1 = lod1_cards(cards, json.loads(cards["lod1_frames"]))
    res1 = optimize_model.optimize_to_budget(
        [pot_src, soil, saucer], budget="small", max_tris=450, atlas=256, out_dir=os.path.join(out, "opaque1"), name="plant_base1",
        method=_arg(2, "scan"), measure=False, keep_work=True,
    )
    print("OPAQUE1", json.dumps({k: res1.get(k) for k in ("method_used", "fallback_reason", "pass", "after")}, default=str))
    base1 = bpy.data.objects["plant_base1_low"]
    far = foliage_cards.make_far_lod([cards1], max_tris=1000, name="plant_far")  # stride 1: coarse cards are kept whole
    far.append(base1)
    stem1 = stem_tube([line[i] for i in range(0, len(line), 2)] or line, 6, "plant_stem_lod1")
    lod1_parts = [*far, stem1]
    print("FAR_PARTS", [(o.name, tris(o)) for o in far])
    dark_mat = atlas_mat.copy()
    dark_mat.name = "leaf_cards_dark"
    foliage_cards.recolor_cards(dark_mat, hue_shift=0.0, sat=1.15, val=0.62, keep_below_sat=0.0)
    dark_cards = cards.copy()
    dark_cards.data = cards.data.copy()
    dark_cards.name = "plant_cards_dark"
    dark_cards.data.materials.clear()
    dark_cards.data.materials.append(dark_mat)
    bpy.context.scene.collection.objects.link(dark_cards)
    sets = {"lod0": [base_low, cards, stem], "lod1": lod1_parts, "dark_lod0": [base_low, dark_cards, stem]}
    for k, parts in sets.items():
        info = export_glb(parts, os.path.join(out, f"plant_{k}.glb"), optimize=False)
        stats[f"{k}_tris"] = sum(tris(p) for p in parts)
        stats[f"{k}_raw_kb"] = round(info["raw_kb"])
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, "work.blend"), compress=True)
    print("BUILD_STATS", json.dumps(stats))
    with open(os.path.join(out, "build_stats.json"), "w") as f:
        json.dump(stats, f, indent=1)


if __name__ == "__main__":
    main()
