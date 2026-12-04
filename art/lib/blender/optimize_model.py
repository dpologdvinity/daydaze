"""One-call optimizer: any imported 3D model to a game-ready GLB inside the budget (Blender 5.3).

Entry point: ``optimize_to_budget(objs, budget="hero", out_dir=..., name=...)``.
CLI (never run from inside a download directory):

    nice -n 19 blender --background --factory-startup --python-exit-code 1 \
      --python art/lib/blender/optimize_model.py -- --in model.gltf \
      --budget hero --out /tmp/optimize/<name>

Pipeline:
  1. Measure the source (kitbash.report): triangles, materials, textures, bbox.
  2. Prepare copies (the originals stay untouched for the before render):
     evaluated meshes (modifiers and shape keys baked in), world transforms
     applied (non-uniform scale, negative scale), flipped
     normals fixed, all objects joined, huge textures shrunk to 2048 first.
     Skinned meshes are refused (rig after optimizing).
  3. Plan. Faces are split into a baked group (everything opaque, one atlas) and
     kept groups that cannot be baked: glass/transmission (exported with
     transmission/blend) and alpha-cut cards (alpha MASK stays). Kept groups keep
     their own material with textures shrunk to ``atlas``. Foliage cards (many
     small alpha-cut triangles, see foliage_cards.py) are not decimated at all
     and get edge bleed on their color texture; ``result["cards"]`` counts them.
     Make the far LOD with ``foliage_cards.make_far_lod``.
  4. The baked group is reduced by ``method`` (default voxel: voxel remesh,
     relax, collapse, snap back onto the original; ``scan`` for detailed scanned
     organic parts such as bark; ``auto`` tries both and keeps the better
     silhouette; see reduce_mesh), smooth-shaded
     by angle, UV re-atlassed unless ``keep_uv`` and the UVs are usable, then
     re-baked from the ORIGINAL high mesh: base, normal, ORM at ``atlas`` px.
  5. Export (meshopt + webp) and run qa_glb.mjs with the budget's flags.
  6. Numbers: before/after tris, materials, texture px, VRAM, KB, bake seconds,
     silhouette IoU from three fixed orthographic views, appearance delta from
     matched studio renders, plus before/after/compare PNGs in ``out_dir``.

shortcut: separate rough/metal/AO maps are always re-baked into one ORM (the
bake path), there is no texture-only fast path; add one if a bake ever proves
too slow for already-small models.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
from collections.abc import Sequence
from typing import Any

import bmesh  # type: ignore[import-not-found]
import bpy  # type: ignore[import-not-found]
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import appearance  # noqa: E402
import kitbash  # noqa: E402
import foliage_cards  # noqa: E402
import ref_match  # noqa: E402
import render_rig  # noqa: E402
from bake_pipeline import auto_uv, bake_high_to_low, smooth_by_angle  # noqa: E402
from export_pipeline import export_glb  # noqa: E402

REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))

# budget -> qa_glb flags: max tris, materials, texture px, VRAM MB.
BUDGETS: dict[str, dict[str, int]] = {
    "hero": {"tris": 8000, "materials": 4, "tex": 1024, "vram": 48},
    "large": {"tris": 20000, "materials": 4, "tex": 1024, "vram": 48},
    "hero_scan": {"tris": 15000, "materials": 4, "tex": 1024, "vram": 48},
    "small": {"tris": 2000, "materials": 2, "tex": 512, "vram": 12},
}
HUGE_TEX = 2048  # textures above this are shrunk before anything else (memory)
MAX_SRC_TEX = 8192  # larger source images are refused (decoding them is the memory blowup)
MAX_INPUT_TRIS = 2_000_000
QA_TIMEOUT_S = 300
# 1k maps are the cap: three 2048 maps are 67 MB of VRAM, over every budget here (qa_glb: 2k only with <= 2 textures).



# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------
def _tris(obj: Any) -> int:
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def _pot_floor(n: int) -> int:
    return 1 << (max(int(n), 1).bit_length() - 1)


def _shrink_images(mat: Any, cap: int, cache: dict[tuple[int, int, int], Any]) -> None:
    """Give ``mat`` private copies of its images, scaled to power-of-two <= ``cap``.

    ``cache`` maps (source image, w, h) to its copy so a texture shared by many
    slots or materials is copied once.
    """
    for n in mat.node_tree.nodes:
        if n.type != "TEX_IMAGE" or not n.image:
            continue
        src = n.image
        w, h = src.size
        if w == 0 or h == 0:
            raise ValueError(f"image {src.name!r} has no pixel data (missing file?): fix the path or remove the texture node")
        if max(w, h) > MAX_SRC_TEX:
            raise ValueError(f"image {src.name!r} is {w}x{h}, over {MAX_SRC_TEX} px: downscale it before optimizing")
        tw, th = _pot_floor(min(w, cap)), _pot_floor(min(h, cap))
        key = (src.as_pointer(), tw, th)
        if key not in cache:
            if src.source == "GENERATED":  # Image.copy() regenerates these blank, so copy the pixels
                img = bpy.data.images.new(src.name, tw, th, alpha=True)
                px = np.empty(w * h * 4, dtype=np.float32)
                src.pixels.foreach_get(px)
                px = px.reshape(h, w, 4)[np.arange(th) * h // th][:, np.arange(tw) * w // tw]  # nearest resample
                img.pixels.foreach_set(px.ravel())
            else:
                img = src.copy()  # never rescale the source image (the "before" uses it)
                img.scale(tw, th)
            img.pack()
            cache[key] = img
        n.image = cache[key]


def _to_mask(mat: Any, cutoff: float = 0.5) -> None:
    """Route the Alpha link through a GREATER_THAN node: the glTF exporter then emits alphaMode MASK."""
    nt = mat.node_tree
    a = kitbash.ensure_principled(mat).inputs["Alpha"]
    if not a.is_linked or a.links[0].from_node.type == "MATH":
        return
    src = a.links[0].from_socket
    gt = nt.nodes.new("ShaderNodeMath")
    gt.operation = "GREATER_THAN"
    gt.inputs[1].default_value = cutoff
    nt.links.new(src, gt.inputs[0])
    nt.links.new(gt.outputs["Value"], a)


def _material_class(mat: Any) -> str:
    """'glass' (cannot be baked), 'cut' (alpha-cut card) or 'opaque'."""
    p = kitbash.ensure_principled(mat)
    if p.inputs["Transmission Weight"].default_value > 0.5 or p.inputs["Transmission Weight"].is_linked:
        return "glass"
    a = p.inputs["Alpha"]
    if a.is_linked:
        return "cut"
    return "glass" if a.default_value < 0.9 else "opaque"


def _refuse_skinned(objs: Sequence[Any]) -> None:
    for o in objs:
        if o.type == "ARMATURE" or o.find_armature() or any(m.type == "ARMATURE" for m in o.modifiers):
            raise ValueError(f"{o.name!r} is skinned: optimizing rigged meshes is out of scope, optimize the static mesh and rig afterwards")


def _prepare(objs: Sequence[Any], name: str, max_input_tris: int, cache: dict[tuple[int, int, int], Any]) -> Any:
    """Copy evaluated meshes to world space, fix winding, join into one object with private materials."""
    meshes = [o for o in objs if o.type == "MESH"]
    if not meshes:
        raise ValueError("nothing to optimize: no mesh objects in the selection")
    total = sum(len(o.data.polygons) for o in meshes)
    if total > max_input_tris:
        raise ValueError(f"{total} source polygons exceed max_input_tris={max_input_tris}: decimate the source first or raise the cap")
    dg = bpy.context.evaluated_depsgraph_get()
    mat_cache: dict[Any, Any] = {}  # source material -> private copy (one per material, not per object)
    parts = []
    for o in meshes:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)  # modifiers + shape keys baked
        me.transform(o.matrix_world)  # bakes non-uniform scale into the vertices
        ob = bpy.data.objects.new(f"{name}_part", me)
        bpy.context.scene.collection.objects.link(ob)
        bm = bmesh.new()
        bm.from_mesh(me)
        if o.matrix_world.determinant() < 0:  # mirrored: winding flipped by the transform
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        if all(len(e.link_faces) == 2 for e in bm.edges) and bm.calc_volume(signed=True) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)  # closed shell facing inward
        bm.to_mesh(me)
        bm.free()
        for s in ob.material_slots:
            src = s.material
            if src is None:  # a hole in the slots would break the bake
                src = mat_cache.setdefault(None, bpy.data.materials.new(f"{name}_default"))
            if src not in mat_cache:
                mc = src.copy()
                mc.use_nodes = True
                kitbash.ensure_principled(mc)
                _shrink_images(mc, HUGE_TEX, cache)
                mat_cache[src] = mc
            s.material = mat_cache[src]
        if not ob.material_slots:
            default = mat_cache.setdefault(None, bpy.data.materials.new(f"{name}_default"))
            default.use_nodes = True
            ob.data.materials.append(default)
        parts.append(ob)
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for ob in parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()  # keeps one slot per distinct material
    high = bpy.context.view_layer.objects.active
    high.name = f"{name}_high"
    if not high.data.uv_layers:
        auto_uv(high)  # textured materials need UVs to bake from; missing UVs get auto_uv
    return high


def _split_by_class(high: Any) -> dict[str, Any]:
    """One object per material class present: 'opaque', 'glass', 'cut' (copies of ``high``)."""
    cls = {i: _material_class(s.material) for i, s in enumerate(high.material_slots)}
    out: dict[str, Any] = {}
    for c in sorted(set(cls.values())):
        ob = high.copy()
        ob.data = high.data.copy()
        ob.name = f"{high.name}_{c}"
        bpy.context.scene.collection.objects.link(ob)
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if cls[f.material_index] != c], context="FACES")
        bm.to_mesh(ob.data)
        bm.free()
        if ob.data.polygons:
            out[c] = ob
        else:
            bpy.data.objects.remove(ob)
    return out


def _decimate(obj: Any, target: int, planar: bool = True) -> None:
    """Reduce ``obj`` to about ``target`` triangles (planar dissolve, then collapse).

    shortcut: no vertex-group boundary protection. Measured on the sneaker it
    made collapse stall and then spike (IoU 0.88 vs 0.96), because scanned
    meshes are mostly UV-split shells, i.e. mostly boundary.
    """
    if _tris(obj) <= target:
        return
    vl = bpy.context.view_layer
    vl.objects.active = obj
    for o in vl.objects:
        o.select_set(o is obj)
    if planar and _tris(obj) > 2.5 * target:  # cheap planar pass first; seams, sharp edges and materials delimit
        m = obj.modifiers.new("planar", "DECIMATE")
        m.decimate_type = "DISSOLVE"
        m.angle_limit = 0.0873  # 5 deg
        m.delimit = {"UV", "SHARP", "MATERIAL"}
        bpy.ops.object.modifier_apply(modifier=m.name)
    for _ in range(5):  # collapse is approximate: re-aim until under target
        cur = _tris(obj)
        if cur <= target:
            return
        m = obj.modifiers.new("collapse", "DECIMATE")
        m.decimate_type = "COLLAPSE"
        m.ratio = max(min(target * 0.97 / cur, 1.0), 0.002)
        m.use_symmetry = False
        m.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=m.name)
    if _tris(obj) > target:
        raise RuntimeError(f"decimation stuck at {_tris(obj)} tris (target {target})")


def _apply(obj: Any, mod: Any) -> None:
    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.view_layer.objects:
        o.select_set(o is obj)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def _diag(obj: Any) -> float:
    lo, hi = kitbash.world_bbox([obj])
    return float((hi - lo).length)


def _voxel(obj: Any, size: float) -> None:
    """Watertight voxel remesh at ``size`` meters (merges shells, fills holes)."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.remesh_voxel_size = size
    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.view_layer.objects:
        o.select_set(o is obj)
    bpy.ops.object.voxel_remesh()


def _smooth_and_snap(obj: Any, high: Any, iterations: int = 6) -> None:
    """Relax slivers, then project every vertex back onto the original surface."""
    m = obj.modifiers.new("relax", "CORRECTIVE_SMOOTH")
    m.iterations, m.factor, m.rest_source = iterations, 0.5, "ORCO"
    _apply(obj, m)
    sw = obj.modifiers.new("snap", "SHRINKWRAP")
    sw.target, sw.wrap_method, sw.offset = high, "NEAREST_SURFACEPOINT", 0.0
    _apply(obj, sw)


METHODS = ("collapse", "twopass", "voxel", "quadriflow", "scan")
AUTO_CANDIDATES = ("voxel", "scan")  # method="auto" tries these and keeps the better silhouette
SCAN_VOXEL_DIV = 400  # scan: voxel size = bbox diagonal / this (a 10 m tree: 2.5 cm)
SCAN_SHELL_FRAC = 0.003  # scan: loose shells under this fraction of the voxel mesh's faces are dropped


def _drop_small_shells(obj: Any, frac: float) -> int:
    """Delete connected face shells smaller than ``frac`` of all faces (never the largest); returns faces dropped."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    seen: set[int] = set()
    shells: list[list[Any]] = []
    for f in bm.faces:
        if f.index in seen:
            continue
        seen.add(f.index)
        stack, grp = [f], []
        while stack:
            a = stack.pop()
            grp.append(a)
            for e in a.edges:
                for g in e.link_faces:
                    if g.index not in seen:
                        seen.add(g.index)
                        stack.append(g)
        shells.append(grp)
    big = max(shells, key=len, default=[])
    bad = [f for g in shells if g is not big and len(g) < frac * len(bm.faces) for f in g]
    bmesh.ops.delete(bm, geom=bad, context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()
    return len(bad)


def _scan(obj: Any, target: int) -> None:
    """Detailed scanned organic part (bark, roots, twigs): voxel close, drop floating debris, plain collapse.

    Unlike ``voxel`` there is no planar dissolve, no relax and no snap: those
    turned a scanned trunk into faceted shards with spiky roots, and the leftover
    twig shells made collapse stall. The source UVs cannot survive (scans are
    UV-split triangle soups with no shared edges to collapse), so the caller
    re-atlases and re-bakes base, normal and ORM from the ORIGINAL mesh: the bark
    detail lives in the normal map, not the triangles.
    """
    _voxel(obj, _diag(obj) / SCAN_VOXEL_DIV)
    _drop_small_shells(obj, SCAN_SHELL_FRAC)
    _decimate(obj, target, planar=False)


def _clean(obj: Any) -> None:
    """Drop zero-area and needle triangles and stray verts left by remesh + snap (qa_glb counts them)."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    # Weld above meshopt's 14-bit position cell (diag/2^13 is ~2 cells): finer features collapse to
    # degenerate triangles on quantization, which qa_glb rejects.
    cell = max(1e-7, _diag(obj) / 8192)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=cell)
    bmesh.ops.dissolve_degenerate(bm, dist=cell, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)  # n-gons with collinear verts would triangulate degenerate at export
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < max(1e-8, 2e-4 * max(e.calc_length() for e in f.edges) ** 2)], context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()


def _quadriflow(obj: Any, target: int, high: Any) -> None:
    """Voxel remesh, Quadriflow to target/2 quads, snap to ``high``, triangulate.

    Quadriflow cancels on voxel meshes it judges non-manifold, and which voxel
    size trips it is unpredictable, so a few sizes are tried before giving up
    (RuntimeError, which reduce_mesh turns into a fallback).
    """
    src = obj.data.copy()
    last = "no attempt"
    try:
        for div in (300, 350, 260, 420):
            obj.data = src.copy()
            _voxel(obj, _diag(obj) / div)
            with bpy.context.temp_override(active_object=obj, selected_objects=[obj], object=obj):
                ret = bpy.ops.object.quadriflow_remesh(target_faces=max(target // 2 - 50, 50), use_mesh_symmetry=False,
                                                       use_preserve_sharp=False, use_preserve_boundary=False, seed=1)
            if ret == {"FINISHED"} and obj.data.polygons:  # the operator can finish with an empty mesh
                break
            last = f"voxel diag/{div}: {sorted(ret)} with {len(obj.data.polygons)} faces"
        else:
            raise RuntimeError(f"quadriflow cancelled at every voxel size (last {last})")
    finally:
        bpy.data.meshes.remove(src)
    _smooth_and_snap(obj, high, 1)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    _decimate(obj, target)  # safety net when quadriflow overshoots


def reduce_mesh(obj: Any, target: int, method: str, high: Any) -> tuple[str, str | None]:
    """Bring ``obj`` (a copy of ``high``) to <= ``target`` triangles by ``method``.

    collapse: planar dissolve + collapse (fast, keeps UVs, ragged on scans).
    twopass: collapse to 2x target, relax, snap to ``high``, collapse to target, snap.
    voxel: voxel remesh at diag/400, relax, collapse to target, snap (clean topology).
    quadriflow: voxel remesh, then Quadriflow to target/2 quads, snap.
    scan: for detailed scanned organic parts (see ``_scan``): fine voxel, drop floating shells, plain collapse.
    auto: run voxel and scan on copies, keep the one with the better silhouette IoU against ``high``
    (smooth products stay voxel; a scanned trunk goes scan). The scores go on ``obj["auto_scores"]``.

    Returns (method actually run, fallback reason or None).
    """
    if method not in (*METHODS, "auto"):
        raise ValueError(f"method must be one of {(*METHODS, 'auto')}")
    if _tris(obj) <= target:
        return ("voxel" if method == "auto" else method), None
    if method == "auto":
        return _auto(obj, target, high)
    reason: str | None = None
    if method == "quadriflow":
        keep = obj.data.copy()  # Quadriflow can fail on odd input: fall back to voxel (clean remesh + collapse)
        try:
            _quadriflow(obj, target, high)
            bpy.data.meshes.remove(keep)
        except RuntimeError as e:
            reason = f"quadriflow failed: {e}"
            print(f"[optimize] {reason}, falling back to voxel", flush=True)
            obj.data = keep
            method = "voxel"
    if method == "collapse":
        _decimate(obj, target)
    elif method == "twopass":
        _decimate(obj, target * 2)
        _smooth_and_snap(obj, high, 3)
        _decimate(obj, target)
        _smooth_and_snap(obj, high, 2)
    elif method == "scan":
        _scan(obj, target)
    elif method == "voxel":
        _voxel(obj, _diag(obj) / 400)
        _smooth_and_snap(obj, high, 2)
        _decimate(obj, target)
        _smooth_and_snap(obj, high, 2)
    _clean(obj)
    return method, reason


def _auto(obj: Any, target: int, high: Any) -> tuple[str, None]:
    """Try each of AUTO_CANDIDATES on a copy of ``obj``, keep the best silhouette IoU (ties and failures favor the first).

    Every temporary object and mesh of a losing or failed candidate is removed, whatever the error.
    """
    src = obj.data.copy()
    best: tuple[float, str, Any] | None = None
    scores: dict[str, str] = {}
    try:
        for m in AUTO_CANDIDATES:
            tmp = bpy.data.objects.new(f"{obj.name}_{m}", src.copy())
            tmp.matrix_world = obj.matrix_world
            bpy.context.scene.collection.objects.link(tmp)
            win = False
            try:
                reduce_mesh(tmp, target, m, high)
                iou = _silhouette_iou([high], [tmp])
                scores[m] = f"{iou:.3f}"
                if best is None or iou > best[0] + 0.01:  # a clear win only: voxel is the safe default
                    if best is not None:
                        _drop(best[2])
                    best, win = (iou, m, tmp), True
            except Exception as e:  # a candidate may fail in many ways (stall, bmesh, remesh); auto must go on
                scores[m] = f"failed: {type(e).__name__}: {e}"
            finally:
                if not win:
                    _drop(tmp)
        if best is None:
            raise RuntimeError(f"auto: every method failed ({scores})")
        old = obj.data
        obj.data = best[2].data.copy()
        _drop(best[2])
        if old.users == 0:
            bpy.data.meshes.remove(old)
    finally:
        bpy.data.meshes.remove(src)
    obj["auto_scores"] = ", ".join(f"{k}={v}" for k, v in scores.items())  # read by _optimize for the result
    print(f"[optimize] auto picked {best[1]}: {obj['auto_scores']}", flush=True)
    return best[1], None


def _drop(obj: Any) -> None:
    """Remove a temporary object and its mesh."""
    me = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    if me.users == 0:
        bpy.data.meshes.remove(me)


def uv_overlap(obj: Any, res: int = 512) -> float:
    """Fraction of covered UV pixels shared by two or more triangles (0 = clean atlas, -1 = no UVs)."""
    if not obj.data.uv_layers:
        return -1.0
    me = obj.data
    me.calc_loop_triangles()
    uv = np.empty(len(me.loops) * 2, dtype=np.float32)
    me.uv_layers.active.uv.foreach_get("vector", uv)
    uv = uv.reshape(-1, 2)
    tri_loops = np.array([t.loops for t in me.loop_triangles]).reshape(-1, 3)
    tri_uv = uv[tri_loops]  # (T, 3, 2)
    if tri_uv.min() < -1e-4 or tri_uv.max() > 1 + 1e-4:
        return 1.0  # tiling or out-of-range: cannot be one atlas
    w = np.array([[0.2, 0.2, 0.6], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [1 / 3, 1 / 3, 1 / 3]], dtype=np.float32)
    pts = np.einsum("sk,tkc->tsc", w, tri_uv)  # (T, S, 2) interior samples
    pix = np.clip((pts * res).astype(np.int64), 0, res - 1)
    key = np.unique((np.arange(len(pix))[:, None] * res * res + pix[..., 1] * res + pix[..., 0]).ravel())
    cnt = np.bincount(key % (res * res), minlength=res * res)
    return float((cnt > 1).sum() / max((cnt > 0).sum(), 1))


def _vram_mb(textures: list[str]) -> float:
    return 0.0 if not textures else sum(int(a) * int(b) * 4 * 4 / 3 for a, b in (t.split()[-1].split("x") for t in textures)) / 1048576


def _silhouette_iou(a: Sequence[Any], b: Sequence[Any]) -> float:
    """Worst IoU of the two objects' silhouettes over three fixed orthographic views (side, end, top)."""
    lo, hi = kitbash.world_bbox(list(a))
    ctr, diag = (lo + hi) / 2, (hi - lo).length
    res = 384
    mmpp = diag * 1.2 * 1000 / res
    ious = []
    for view, (cu, cv) in (("side", (ctr.x, ctr.z)), ("end", (ctr.y, ctr.z)), ("front", (ctr.x, ctr.y))):
        fr = ref_match.Frame(res, res, mmpp, (res / 2 - cu * 1000 / mmpp, res / 2 + cv * 1000 / mmpp), view)
        ma, mb = (ref_match.render_silhouette(list(o), fr) for o in (a, b))
        ious.append(float((ma & mb).sum() / max((ma | mb).sum(), 1)))
    return min(ious)


def _qa(glb: str, budget: dict[str, int]) -> dict[str, Any]:
    cmd = ["node", os.path.join(HERE, "qa_glb.mjs"), glb, "--json", "--max-tris", str(budget["tris"]),
           "--max-materials", str(budget["materials"]), "--max-tex", str(budget["tex"]),
           "--max-vram-mb", str(budget["vram"]), "--no-ground", "--long-axis", "any"]  # long cars and planes are fine
    try:
        r = subprocess.run(cmd, cwd=REPO, capture_output=True, text=True, check=False, timeout=QA_TIMEOUT_S)
    except FileNotFoundError as e:
        raise RuntimeError("qa_glb.mjs needs `node` on PATH (Node 22+); it was not found") from e
    except subprocess.TimeoutExpired as e:
        raise RuntimeError(f"qa_glb.mjs timed out after {QA_TIMEOUT_S} s on {glb}") from e
    if r.returncode == 2 or not r.stdout.strip():
        raise RuntimeError(f"qa_glb.mjs could not read {glb}: {r.stderr[-300:]}")
    rep: dict[str, Any] = json.loads(r.stdout.splitlines()[0])
    rep["pass"] = r.returncode == 0
    return rep


_DATA_KINDS = ("objects", "meshes", "materials", "images", "node_groups", "cameras", "lights", "worlds", "scenes")


def _snapshot() -> dict[str, set[Any]]:
    return {k: set(getattr(bpy.data, k)) for k in _DATA_KINDS}


def _remove_new(before: dict[str, set[Any]]) -> None:
    """Delete every datablock created since ``before`` (temporary parts, copies, bake images)."""
    for k in _DATA_KINDS:
        coll = getattr(bpy.data, k)
        for blk in [b for b in coll if b not in before[k]]:
            if k == "scenes" and len(coll) <= 1:
                continue
            coll.remove(blk, do_unlink=True) if k == "objects" else coll.remove(blk)


# --------------------------------------------------------------------------
# public API
# --------------------------------------------------------------------------
def optimize_to_budget(
    objs: Sequence[Any],
    *,
    budget: str = "hero",
    out_dir: str,
    name: str,
    max_tris: int | None = None,
    atlas: int | None = None,
    keep_uv: bool = True,
    method: str = "voxel",
    max_input_tris: int = MAX_INPUT_TRIS,
    measure: bool = True,
    keep_work: bool = False,
    clearcoat: tuple[float, float] | None = None,
) -> dict[str, Any]:
    """Optimize ``objs`` to ``budget`` and export ``<out_dir>/<name>.opt.glb``.

    ``clearcoat=(weight, roughness)`` adds a clear coat to the baked material
    (car paint); the bake itself cannot carry one. ``method`` may be "auto".

    Returns before/after numbers, the qa_glb report (``qa``, with ``pass``), the
    GLB path, ``method_used`` / ``fallback_reason``, ``uv_kept`` and (when
    ``measure``) silhouette IoU, appearance delta and render PNGs. The source
    objects are left unchanged, and every temporary object, mesh, material and
    image is removed afterwards (also on failure) unless ``keep_work``.
    Raises ValueError for skinned meshes, an empty selection, a bad budget,
    ``name``, ``max_tris``, ``method`` or ``atlas`` (default 1024, capped by the budget), too many input triangles,
    or a material/atlas combination the budget cannot pass.
    """
    if budget not in BUDGETS:
        raise ValueError(f"budget must be one of {sorted(BUDGETS)}")
    if method not in (*METHODS, "auto"):
        raise ValueError(f"method must be one of {(*METHODS, 'auto')}")
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", name) or name in (".", ".."):
        raise ValueError(f"name {name!r} must match [A-Za-z0-9_.-]+ (no path separators)")
    if max_tris is not None and (isinstance(max_tris, bool) or not isinstance(max_tris, int) or max_tris <= 0):
        raise ValueError(f"max_tris must be a positive int, got {max_tris!r}")
    bud = dict(BUDGETS[budget])
    atlas = min(1024, bud["tex"]) if atlas is None else atlas  # default: 1k, or the budget's cap if lower
    if atlas < 64 or atlas & (atlas - 1):
        raise ValueError(f"atlas {atlas} must be a power of two")
    if clearcoat is not None and not (len(clearcoat) == 2 and all(0.0 <= c <= 1.0 for c in clearcoat)):
        raise ValueError(f"clearcoat must be (weight, roughness) in 0..1, got {clearcoat!r}")
    if not any(o.type == "MESH" for o in objs):
        raise ValueError("nothing to optimize: no mesh objects in the selection")
    _refuse_skinned(objs)
    if max_tris:
        bud["tris"] = max_tris
    if atlas > bud["tex"]:
        raise ValueError(f"atlas {atlas} is over the {budget} texture cap {bud['tex']}")
    vram = 3 * atlas * atlas * 4 * 4 / 3 / 1048576  # base + normal + ORM, RGBA8 + mips
    if vram > bud["vram"]:
        raise ValueError(f"three {atlas}px maps need {vram:.0f} MB, over the {budget} VRAM cap {bud['vram']} MB: use atlas 1024")

    # State to restore: scene settings the renders touch, selection, active object, hide flags.
    sc = bpy.context.scene
    view = bpy.context.view_layer
    view.update()
    saved = {
        "scene": (sc.world, sc.camera, sc.render.engine, sc.render.resolution_x, sc.render.resolution_y),
        "selected": [o for o in view.objects if o is not None and o.select_get()],  # None: objects deleted earlier (kitbash.normalize drops empties)
        "active": view.objects.active,
        "hide": [(o, o.hide_render, o.hide_viewport) for o in objs],
    }
    snap = _snapshot()
    try:
        return _optimize(objs, bud, budget, out_dir, name, atlas, keep_uv, method, max_input_tris, measure, clearcoat)
    finally:
        if view.objects.active is not None and view.objects.active.mode != "OBJECT":
            bpy.ops.object.mode_set(mode="OBJECT")
        if not keep_work:
            _remove_new(snap)
        sc.world, sc.camera, sc.render.engine, sc.render.resolution_x, sc.render.resolution_y = saved["scene"]
        view.update()
        for o in view.objects:
            if o is not None:
                o.select_set(o in saved["selected"])
        view.objects.active = saved["active"]
        for o, hr, hv in saved["hide"]:
            o.hide_render, o.hide_viewport = hr, hv


def _optimize(objs: Sequence[Any], bud: dict[str, int], budget: str, out_dir: str, name: str, atlas: int,
              keep_uv: bool, method: str, max_input_tris: int, measure: bool, clearcoat: tuple[float, float] | None) -> dict[str, Any]:
    os.makedirs(out_dir, exist_ok=True)
    bpy.context.view_layer.update()  # freshly created/moved objects have stale matrix_world
    before = kitbash.report(list(objs))
    src_meshes = [o for o in objs if o.type == "MESH"]
    cache: dict[tuple[int, int, int], Any] = {}
    high = _prepare(objs, name, max_input_tris, cache)
    before_tris = _tris(high)  # evaluated (modifiers applied), unlike report()
    groups = _split_by_class(high)

    # Kept (unbakeable) groups first, so the baked atlas gets the remaining triangles.
    kept = {c: o for c, o in groups.items() if c != "opaque"}
    n_mats = int("opaque" in groups) + sum(len({p.material_index for p in o.data.polygons}) for o in kept.values())  # used slots only
    if n_mats > bud["materials"]:
        raise ValueError(f"{n_mats} materials after merging (1 baked + {n_mats - 1} glass/alpha-cut) exceed the budget of {bud['materials']}: "
                         "merge the glass or alpha-cut materials in the source first")
    card_tris = sum(_tris(o) for c, o in kept.items() if c == "cut" and foliage_cards.is_card_group(o))
    if card_tris > 0.8 * bud["tris"]:
        raise ValueError(f"foliage cards alone are {card_tris} triangles, over 80% of the {bud['tris']}-triangle budget, and cards are never decimated: "
                         "make a far LOD with foliage_cards.make_far_lod, use a larger budget or max_tris, or use fewer cards")
    if clearcoat is not None and "opaque" not in groups:
        print("[optimize] warning: clearcoat ignored, the model has no opaque (baked) material", flush=True)
    kept_share = int(bud["tris"] * 0.25)
    cards = 0
    for c, o in kept.items():
        is_cards = c == "cut" and foliage_cards.is_card_group(o)
        if is_cards:  # leaf cards are kept whole: decimating independent quads destroys them
            cards += len(o.data.polygons)
        else:
            _decimate(o, max(kept_share // max(len(kept), 1), 32))
        for s in o.material_slots:
            _shrink_images(s.material, atlas, cache)
            if c == "cut":
                _to_mask(s.material)
                if is_cards:
                    base = kitbash._socket_image(s.material, "Base Color")
                    if base is not None:
                        foliage_cards.bleed_edges(base)  # no dark fringes (the image is a private copy)
    final = list(kept.values())
    stats: dict[str, Any] = {}
    bake_s = 0.0
    method_used: str = method
    fallback: str | None = None
    uv_kept = False
    low_scores: str | None = None
    if "opaque" in groups:
        op = groups["opaque"]
        mats = len(op.material_slots)
        low = op.copy()
        low.data = op.data.copy()
        low.name = f"{name}_low"
        bpy.context.scene.collection.objects.link(low)
        method_used, fallback = reduce_mesh(low, max(bud["tris"] - sum(_tris(o) for o in kept.values()), 64), method, op)
        low_scores = low.get("auto_scores")
        smooth_by_angle(low)
        uv_kept = method_used == "collapse" and keep_uv and mats == 1 and 0 <= uv_overlap(low) < 0.05
        if not uv_kept:
            while low.data.uv_layers:
                low.data.uv_layers.remove(low.data.uv_layers[0])  # merged materials / overlapping UVs: fresh atlas
            auto_uv(low)
        t0 = time.time()
        res = bake_high_to_low([op], low, atlas, out_dir, name=name)
        bake_s = time.time() - t0
        stats = res["stats"]
        final.insert(0, low)
        if clearcoat is not None:  # the bake produces a fresh material: put the lacquer on it (KHR_materials_clearcoat)
            kitbash.set_clearcoat(low.material_slots[0].material, *clearcoat)
    glb = os.path.join(out_dir, f"{name}.glb")
    info = export_glb(final, glb)
    qa = _qa(info["optimized"], bud)

    result: dict[str, Any] = {
        "budget": budget, "method_used": method_used, "fallback_reason": fallback, "uv_kept": uv_kept,
        "glb": info["optimized"], "qa": qa, "pass": qa["pass"],
        "before": {"tris": before_tris, "materials": len(before["materials"]),
                   "textures": before["textures"], "bbox_m": before["bbox_m"]},
        "after": {"tris": sum(_tris(o) for o in final), "materials": qa["materials"], "textures": qa["textures"],
                  "vram_mb": qa["vramMb"], "glb_kb": round(info["opt_kb"], 1), "bbox_m": qa["bboxMeters"]},
        "cards": cards, "auto_scores": low_scores, "bake_seconds": round(bake_s, 1), "bake_stats": stats,
        "silhouette_iou": None, "appearance_delta": None, "appearance_ratios": None, "pngs": [],
    }
    if measure:
        # studio_render hides every mesh it was not given (and restores them), so no manual hiding.
        pngs = [os.path.join(out_dir, f"{name}_{k}.png") for k in ("before", "after", "compare")]
        render_rig.studio_render(src_meshes, pngs[0], res=512, samples=32)
        render_rig.studio_render(final, pngs[1], res=512, samples=32)
        ra, rb = ref_match.load_image(pngs[0]), ref_match.load_image(pngs[1])
        ref_match.save_image(pngs[2], np.hstack([ra[..., :3], rb[..., :3]]))
        app = appearance.report(pngs[0], pngs[1])
        result.update(silhouette_iou=round(_silhouette_iou(src_meshes, final), 4),
                      appearance_delta=app["palette"].get("delta"), appearance_ratios=app["ratios"], pngs=pngs)
    return result


def _cli(argv: list[str]) -> int:
    """Run the optimizer on a file; returns the exit code (0 pass, 2 QA failed)."""
    import argparse

    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="src", required=True)
    ap.add_argument("--budget", default="hero", choices=sorted(BUDGETS))
    ap.add_argument("--out", required=True)
    ap.add_argument("--name")
    ap.add_argument("--max-tris", type=int)
    ap.add_argument("--max-input-tris", type=int, default=MAX_INPUT_TRIS)
    ap.add_argument("--method", default="voxel", choices=(*METHODS, "auto"), help="auto: try voxel and scan, keep the better silhouette")
    ap.add_argument("--atlas", type=int, help="map size in px (power of two); default 1024 or the budget cap")
    ap.add_argument("--height", type=float, help="normalize to this height in meters first")
    ap.add_argument("--clearcoat", nargs=2, type=float, metavar=("WEIGHT", "ROUGHNESS"), help="clear coat on the baked material, e.g. 1.0 0.05")
    ap.add_argument("--length", type=float, help="normalize the longest extent to this many meters (cars)")
    ap.add_argument("--long-axis", choices=("X", "Y", "Z"), help="turn the model so its longest extent lies on this axis")
    a = ap.parse_args(argv)
    kitbash.clean_scene()  # first: otherwise the default Cube is normalized and baked with the model
    objs = kitbash.import_asset(a.src)
    kitbash.normalize(objs, target_height_m=a.height, length_m=a.length, long_axis=a.long_axis)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    name = a.name or os.path.basename(a.out.rstrip("/"))
    res = optimize_to_budget(meshes, budget=a.budget, out_dir=a.out, name=name, max_tris=a.max_tris, atlas=a.atlas,
                             method=a.method, max_input_tris=a.max_input_tris,
                             clearcoat=tuple(a.clearcoat) if a.clearcoat else None)
    print("OPTIMIZE_RESULT " + json.dumps(res, default=str))
    print("QA PASS" if res["pass"] else "QA FAIL: " + "; ".join(res["qa"]["failures"]))
    return 0 if res["pass"] else 2


if __name__ == "__main__":
    sys.exit(_cli(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []))
