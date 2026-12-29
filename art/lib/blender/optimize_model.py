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
     Rigged meshes take the skinned path instead (see ``optimize_to_budget``).
  3. Plan. Faces are split into a baked group (everything opaque, one atlas) and
     kept groups that cannot be baked: glass/transmission (exported with
     transmission/blend) and alpha-cut cards (alpha MASK stays). Kept groups keep
     their own material with textures shrunk to ``atlas``. Foliage cards (many
     small alpha-cut triangles, see foliage_cards.py) are not decimated at all
     and get edge bleed on their color texture; ``result["cards"]`` counts them.
     Make the far LOD with ``foliage_cards.make_far_lod``.
  4. The baked group is reduced by ``method`` (default voxel when ``method`` is None: voxel remesh,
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

import hashlib
import json
import math
import os
import re
import subprocess
import sys
import time
from collections.abc import Callable, Sequence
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
from bake_pipeline import auto_uv, bake_high_to_low, smooth_by_angle, wire_orm  # noqa: E402
from export_pipeline import export_glb  # noqa: E402

REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))

# budget -> qa_glb flags: max tris, materials, texture px, VRAM MB.
# 1k maps are the cap: three 2048 maps are 67 MB of VRAM, over every budget here (qa_glb: 2k only with <= 2 textures).
BUDGETS: dict[str, dict[str, int]] = {
    "hero": {"tris": 16000, "materials": 4, "tex": 1024, "vram": 48},
    "large": {"tris": 40000, "materials": 4, "tex": 1024, "vram": 48},
    "hero_scan": {"tris": 30000, "materials": 4, "tex": 1024, "vram": 48},
    "small": {"tris": 4000, "materials": 2, "tex": 512, "vram": 12},
}
HUGE_TEX = 2048  # textures above this are shrunk before anything else (memory)
MAX_SRC_TEX = 8192  # larger source images are refused (decoding them is the memory blowup)
MAX_INPUT_TRIS = 4_000_000
QA_TIMEOUT_S = 300
CANDIDATE_S = 240.0  # hard wall-clock cap per reduction candidate (voxel, scan, collapse...); checked between every stage and loop pass
AUTO_TOTAL_S = 480.0  # method="auto": past this the remaining candidates are skipped and collapse is the fallback
MAX_VOXEL_FACES = 1_500_000  # estimated faces of a voxel remesh; above this the voxel size is coarsened (a Blender operator cannot be interrupted)
PLANAR_MAX_TRIS = 100_000  # the cheap 5 degree planar dissolve is skipped above this many tris when ...
PLANAR_FLAT_FRAC = 0.2  # ... this share of the surface area faces one direction: on a dense voxel mesh a flat table top is one
# huge coplanar region and Blender's dissolve then runs for 15+ minutes (the coffee-table hang); collapse alone handles it.
# Bumpy dense meshes (no big flat region) still get the dissolve: skipping it changes the topology and the baked normal detail.
MAX_DECIMATE_PASSES = 8  # collapse re-aims at most this often


class StageTimeout(RuntimeError):
    """A reduction stage ran past its deadline (the message names the stage and elapsed seconds)."""


class _Watchdog:
    """Per-candidate deadline plus stage heartbeats. Blender operators cannot be interrupted, so the deadline is
    checked BETWEEN stages and loop passes; big operators are kept small by estimates (see ``_voxel``)."""

    def __init__(self) -> None:
        """Create an idle watchdog state (no label, no deadline)."""
        self.label, self.t0, self.limit, self.stage = "", time.time(), None, "idle"

    def start(self, label: str, limit_s: float | None) -> None:
        """Begin timing a stage; limit_s is the soft deadline checked by check()."""
        self.label, self.t0, self.limit, self.stage = label, time.time(), limit_s, "start"

    def beat(self, stage: str, detail: str = "") -> None:
        """Print ``[optimize] <label> | <stage> +<elapsed>s`` and raise StageTimeout when the deadline has passed."""
        self.stage = stage
        el = time.time() - self.t0
        print(f"[optimize] {self.label or 'reduce'} | {stage}{' ' + detail if detail else ''} (+{el:.0f}s)", flush=True)
        self.check()

    def check(self) -> None:
        """Raise StageTimeout when the current stage has run past its deadline."""
        el = time.time() - self.t0
        if self.limit is not None and el > self.limit:
            raise StageTimeout(f"{self.label or 'reduce'}: stage '{self.stage}' is past its {self.limit:.0f}s deadline ({el:.0f}s elapsed)")


_WD = _Watchdog()


def arm_hard_timeout(seconds: float) -> Any:
    """Last resort for a Blender operator that never returns (it cannot be interrupted from Python): after ``seconds`` print the
    stage that is stuck and exit 124. A timer thread prints the message; ``faulthandler`` (C thread, needs no GIL) dumps the
    Python stack and exits 20 s later in case the GIL is held. Checked in test_optimize_gaps (section 6): the timer thread does fire and
    exit 124 during a long bpy.ops call (Blender releases the GIL inside operators). Only the CLI arms it: a library caller keeps its process."""
    import faulthandler
    import threading

    def fire() -> None:
        print(f"[optimize] WATCHDOG: no result after {seconds:.0f} s, stuck in {_WD.label or 'setup'} stage '{_WD.stage}' "
              f"(+{time.time() - _WD.t0:.0f} s into it); rerun with --method collapse, a smaller --max-input-tris or a lower voxel cost", flush=True)
        os._exit(124)

    t = threading.Timer(seconds, fire)
    t.daemon = True
    t.start()
    faulthandler.dump_traceback_later(seconds + 20, exit=True)
    return t


def disarm_hard_timeout(timer: Any) -> None:
    """Cancel what ``arm_hard_timeout`` armed."""
    import faulthandler

    timer.cancel()
    faulthandler.cancel_dump_traceback_later()



# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------
def _tris(obj: Any) -> int:
    """Triangle count of a mesh object (n-gons counted as fans)."""
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def _pot_floor(n: int) -> int:
    """Largest power of two not above n (texture sizes stay power-of-two for GPUs)."""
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
                img.colorspace_settings.name = src.colorspace_settings.name  # BEFORE the pixels (after zeroes them)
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


def _rig_of(objs: Sequence[Any]) -> tuple[list[Any], list[Any]]:
    """(armatures, skinned meshes) of ``objs``: meshes with an Armature modifier or armature parent, plus armature objects."""
    arms: list[Any] = [o for o in objs if o.type == "ARMATURE"]
    skinned: list[Any] = []
    for o in objs:
        if o.type != "MESH":
            continue
        mods = [m.object for m in o.modifiers if m.type == "ARMATURE" and m.object is not None]
        if mods or o.find_armature():
            skinned.append(o)
            for a in [*mods, o.find_armature()]:
                if a is not None and a not in arms:
                    arms.append(a)
    return arms, skinned


def _check_rig(arms: list[Any], skinned: list[Any], static: list[Any]) -> None:
    """Clear refusals for rigs the skinned path cannot keep intact."""
    if static:
        raise ValueError(f"mixed selection: {static[0].name!r} is static but {skinned[0].name!r} is skinned; optimize them separately")
    if not arms or not any(a.data.bones for a in arms):
        raise ValueError(f"{skinned[0].name!r} is skinned but no armature with bones was found: select the armature too or fix the Armature modifier")
    if len(arms) > 1:
        raise ValueError(f"{len(arms)} armatures ({', '.join(a.name for a in arms)}): optimize one rig per call (joining meshes of different armatures would re-skin them)")
    bones = {b.name for a in arms for b in a.data.bones}
    for o in skinned:
        if o.data.shape_keys:
            raise ValueError(f"{o.name!r} has shape keys: Decimate cannot be applied to a mesh with shape keys; apply or remove them first (Object > Shape Keys > Delete All, after baking the pose you want)")
        if not o.vertex_groups:
            raise ValueError(f"{o.name!r} has an Armature modifier but no vertex groups (skin weights): cannot optimize it as rigged")
        if not bones & {g.name for g in o.vertex_groups}:
            raise ValueError(f"{o.name!r}: no vertex group matches a bone name of the armature, the weights are not usable")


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


def _used_materials(obj: Any) -> list[Any]:
    """Distinct materials that at least one face of ``obj`` uses."""
    used = {p.material_index for p in obj.data.polygons}
    out: list[Any] = []
    for i, s in enumerate(obj.material_slots):
        if i in used and s.material is not None and s.material not in out:
            out.append(s.material)
    return out


def _tex_nodes(mat: Any) -> list[Any]:
    """Image texture nodes of a material that actually have an image loaded."""
    return [n for n in mat.node_tree.nodes if n.type == "TEX_IMAGE" and n.image]


def _drop_unused_tex(mat: Any) -> int:
    """Remove image nodes whose color/alpha outputs feed nothing (a map nobody samples still ships as a texture); returns how many."""
    nt = mat.node_tree
    dead = [n for n in _tex_nodes(mat) if not any(o.is_linked for o in n.outputs)]
    for n in dead:
        nt.nodes.remove(n)
    return len(dead)


def _direct_image(sock: Any) -> Any | None:
    """The image feeding ``sock`` straight from an image node (no math or separate node in between), else None."""
    if not sock.is_linked:
        return None
    n = sock.links[0].from_node
    return n.image if n.type == "TEX_IMAGE" and n.image else None


def _pack_orm(mat: Any) -> bool:
    """Pack separate roughness / metallic (/ AO) images into one ORM image (R=AO, G=roughness, B=metallic). True when packed.

    Only the plain wiring is handled (an image node straight into Roughness, Metallic, and the glTF Material Output group's
    Occlusion); anything else, or an already packed map, is left alone and the exporter deals with it.
    """
    bsdf = kitbash.ensure_principled(mat)
    rough, metal = _direct_image(bsdf.inputs["Roughness"]), _direct_image(bsdf.inputs["Metallic"])
    if rough is None or metal is None or rough == metal:
        return False
    grp = next((n for n in mat.node_tree.nodes if n.type == "GROUP" and "Occlusion" in n.inputs), None)
    ao = _direct_image(grp.inputs["Occlusion"]) if grp is not None else None
    imgs = [i for i in (ao, rough, metal) if i is not None]
    w, h = max(i.size[0] for i in imgs), max(i.size[1] for i in imgs)

    def channel(img: Any) -> np.ndarray:
        # Never change colorspace_settings here: on a generated image that zeroes the pixel buffer. Image.pixels already holds the
        # stored (raw) values whatever the label, which is what a data map needs.
        px = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(img.size[1], img.size[0], 4)
        return px[np.arange(h) * img.size[1] // h][:, np.arange(w) * img.size[0] // w, 0]  # nearest resample, red channel

    orm = np.ones((h, w, 4), dtype=np.float32)
    if ao is not None:
        orm[..., 0] = channel(ao)
    orm[..., 1], orm[..., 2] = channel(rough), channel(metal)
    img = bpy.data.images.new(f"{mat.name}_orm", w, h, alpha=False)
    kitbash.set_image_pixels(img, orm, "Non-Color")
    nt = mat.node_tree
    for sock in (bsdf.inputs["Roughness"], bsdf.inputs["Metallic"]):
        nt.links.remove(sock.links[0])
    wire_orm(nt, bsdf, img)
    _drop_unused_tex(mat)
    return True


def _uv_digest(obj: Any) -> str:
    """SHA-1 of every UV layer's coordinates (names and values): equal digests mean byte-identical UVs."""
    h = hashlib.sha1()
    for layer in obj.data.uv_layers:
        arr = np.empty(len(layer.uv) * 2, dtype=np.float32)
        layer.uv.foreach_get("vector", arr)
        h.update(layer.name.encode())
        h.update(arr.tobytes())
    return h.hexdigest()


def _repack_fit(high: Any, bud: dict[str, int], atlas: int, tris: int) -> str | None:
    """None when the prepared model is already inside ``bud`` (so no decimation or bake is needed), else why not."""
    if tris > bud["tris"]:
        return f"{tris} triangles > {bud['tris']}"
    mats = _used_materials(high)
    if len(mats) > bud["materials"]:
        return f"{len(mats)} materials > {bud['materials']}"
    imgs = {n.image for m in mats for n in _tex_nodes(m)}
    mb = sum(_pot_floor(min(i.size[0], atlas)) * _pot_floor(min(i.size[1], atlas)) * 4 * 4 / 3 for i in imgs) / 1048576
    if mb > bud["vram"]:
        return f"textures need about {mb:.0f} MB at {atlas} px > {bud['vram']} MB"
    return None


def _repack(high: Any, bud: dict[str, int], budget: str, out_dir: str, name: str, atlas: int, clearcoat: tuple[float, float] | None,
            measure: bool, before: dict[str, Any], before_tris: int, src_meshes: Sequence[Any], cache: dict[tuple[int, int, int], Any]) -> dict[str, Any]:
    """The already-in-budget path: no reduction, no bake, UVs untouched. Resize maps, drop unused ones, pack ORM, export."""
    _WD.start("repack", None)
    uv_before = _uv_digest(high)
    mats = _used_materials(high)
    dropped = packed = 0
    for m in mats:
        _shrink_images(m, atlas, cache)  # power-of-two, <= atlas
        if _material_class(m) == "cut":
            _to_mask(m)
        dropped += _drop_unused_tex(m)  # first: nothing samples these, they would still ship
        packed += int(_pack_orm(m))
        if clearcoat is not None:
            kitbash.set_clearcoat(m, *clearcoat)
    _WD.beat("export", f"{len(mats)} materials, {dropped} unused maps dropped, {packed} ORM packed")
    high.name = name
    uv_after = _uv_digest(high)
    if uv_after != uv_before:
        raise RuntimeError("repack changed the UVs (bug): refusing to export")
    glb = os.path.join(out_dir, f"{name}.glb")
    info = export_glb([high], glb)
    qa = _qa(info["optimized"], bud)
    result: dict[str, Any] = {
        "plan": "repack", "budget": budget, "method_used": "none", "fallback_reason": None, "uv_kept": True, "uv_digest": uv_after,
        "glb": info["optimized"], "qa": qa, "pass": qa["pass"],
        "before": {"tris": before_tris, "materials": len(before["materials"]), "textures": before["textures"], "bbox_m": before["bbox_m"]},
        "after": {"tris": _tris(high), "materials": qa["materials"], "textures": qa["textures"], "vram_mb": qa["vramMb"],
                  "glb_kb": round(info["opt_kb"], 1), "bbox_m": qa["bboxMeters"]},
        "cards": 0, "auto_scores": None, "bake_seconds": 0.0, "bake_stats": {}, "unused_maps_dropped": dropped, "orm_packed": packed,
        "silhouette_iou": None, "appearance_delta": None, "appearance_ratios": None, "pngs": [],
    }
    if measure:
        _measure(src_meshes, [high], out_dir, name, result)
    return result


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


def _flat_fraction(obj: Any) -> float:
    """Share of the surface area whose face normals fall in the single most common ~3 degree direction bin (a flat table top: ~0.35)."""
    me = obj.data
    n = len(me.polygons)
    if n == 0:
        return 0.0
    nor = np.empty(n * 3, dtype=np.float32)
    area = np.empty(n, dtype=np.float32)
    me.polygons.foreach_get("normal", nor)
    me.polygons.foreach_get("area", area)
    _, inv = np.unique(np.round(nor.reshape(n, 3) / 0.05).astype(np.int32), axis=0, return_inverse=True)
    return float(np.bincount(inv.ravel(), weights=area).max() / max(float(area.sum()), 1e-12))


def _decimate(obj: Any, target: int, planar: bool = True, planar_deg: float | None = None) -> None:
    """Reduce ``obj`` to about ``target`` triangles (planar dissolve, then collapse).

    ``planar_deg`` (architecture): always dissolve faces within that many degrees of
    coplanar first (UV and material borders delimit), so walls and roof planes stay flat
    instead of being crumpled by the collapse; without it the cheap 5 degree pass only runs
    when the mesh has more than 2.5x the target.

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
    _WD.beat("planar dissolve", f"{_tris(obj)} tris")
    if planar_deg:
        m = obj.modifiers.new("planar", "DECIMATE")
        m.decimate_type = "DISSOLVE"
        m.angle_limit = math.radians(planar_deg)
        m.delimit = {"UV", "MATERIAL"}  # SHARP would pin every noisy imported edge
        bpy.ops.object.modifier_apply(modifier=m.name)
    elif planar and _tris(obj) > PLANAR_MAX_TRIS and _flat_fraction(obj) > PLANAR_FLAT_FRAC:
        print(f"[optimize] skipping the planar dissolve: {_tris(obj)} tris with a huge flat region (it stalls on those)", flush=True)
    elif planar and _tris(obj) > 2.5 * target:  # cheap planar pass first; seams, sharp edges and materials delimit
        m = obj.modifiers.new("planar", "DECIMATE")
        m.decimate_type = "DISSOLVE"
        m.angle_limit = 0.0873  # 5 deg
        m.delimit = {"UV", "SHARP", "MATERIAL"}
        bpy.ops.object.modifier_apply(modifier=m.name)
    for i in range(MAX_DECIMATE_PASSES):  # collapse is approximate: re-aim until under target
        cur = _tris(obj)
        if cur <= target:
            return
        _WD.beat(f"collapse pass {i + 1}", f"{cur} -> {target} tris")
        m = obj.modifiers.new("collapse", "DECIMATE")
        m.decimate_type = "COLLAPSE"
        m.ratio = max(min(target * 0.97 / cur, 1.0), 0.002)
        m.use_symmetry = False
        m.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=m.name)
    if _tris(obj) > target:
        raise RuntimeError(f"decimation stuck at {_tris(obj)} tris (target {target})")


def _apply(obj: Any, mod: Any) -> None:
    """Apply a modifier on obj (modifier_apply needs obj active and alone selected)."""
    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.view_layer.objects:
        o.select_set(o is obj)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def _diag(obj: Any) -> float:
    """World-space bounding-box diagonal of obj, in meters."""
    lo, hi = kitbash.world_bbox([obj])
    return float((hi - lo).length)


def _voxel(obj: Any, size: float) -> None:
    """Watertight voxel remesh at ``size`` meters (merges shells, fills holes)."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.to_mesh(obj.data)
    bm.free()
    area = sum(p.area for p in obj.data.polygons)
    if area / (size * size) > MAX_VOXEL_FACES:  # ~faces = area / size^2; coarsen so the (uninterruptible) operator stays bounded
        size = math.sqrt(area / MAX_VOXEL_FACES)
        print(f"[optimize] voxel size coarsened to {size * 1000:.1f} mm (~{MAX_VOXEL_FACES} faces at most)", flush=True)
    _WD.beat("voxel remesh", f"size {size * 1000:.1f} mm")
    obj.data.remesh_voxel_size = size
    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.view_layer.objects:
        o.select_set(o is obj)
    bpy.ops.object.voxel_remesh()
    _WD.beat("voxel remesh done", f"{len(obj.data.polygons)} faces")


def _smooth_and_snap(obj: Any, high: Any, iterations: int = 6) -> None:
    """Relax slivers, then project every vertex back onto the original surface."""
    _WD.beat("relax + snap", f"{_tris(obj)} tris")
    m = obj.modifiers.new("relax", "CORRECTIVE_SMOOTH")
    m.iterations, m.factor, m.rest_source = iterations, 0.5, "ORCO"
    _apply(obj, m)
    _WD.beat("snap to original")
    sw = obj.modifiers.new("snap", "SHRINKWRAP")
    sw.target, sw.wrap_method, sw.offset = high, "NEAREST_SURFACEPOINT", 0.0
    _apply(obj, sw)


METHODS = ("collapse", "twopass", "voxel", "quadriflow", "scan")
AUTO_CANDIDATES = ("voxel", "scan")  # method="auto" tries these and keeps the better silhouette
SCAN_VOXEL_DIV = 400  # scan: voxel size = bbox diagonal / this (a 10 m tree: 2.5 cm)
AUTO_GOOD_IOU = 0.985  # auto: a first candidate at least this good ends the search (scan cannot clearly win)
AUTO_SLOW_TRIS = 50_000  # auto: above this many input triangles only the first candidate runs (the second took > 15 min on 99k)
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
        if len(seen) % 5000 < 8:
            _WD.check()  # a pure-Python loop: honor the deadline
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


def reduce_mesh(obj: Any, target: int, method: str, high: Any, *, weld: bool = True, planar_deg: float | None = None,
                time_budget_s: float | None = None, stuck_fallback: bool = True,
                candidate_s: float | None = CANDIDATE_S) -> tuple[str, str | None]:
    """Bring ``obj`` (a copy of ``high``) to <= ``target`` triangles by ``method``.

    collapse: planar dissolve + collapse (fast, keeps UVs, ragged on scans).
    twopass: collapse to 2x target, relax, snap to ``high``, collapse to target, snap.
    voxel: voxel remesh at diag/400, relax, collapse to target, snap (clean topology). A stuck
      decimation falls back to scan (reported in the returned reason).
    quadriflow: voxel remesh, then Quadriflow to target/2 quads, snap.
    scan: for detailed scanned organic parts (see ``_scan``): fine voxel, drop floating shells, plain collapse.
    auto: run voxel and scan on copies, keep the one with the better silhouette IoU against ``high``
    (smooth products stay voxel; a scanned trunk goes scan). The scores go on ``obj["auto_scores"]``.
    Guards against a runaway: the second candidate is skipped when the first already scores
    ``AUTO_GOOD_IOU``, when the mesh has more than ``AUTO_SLOW_TRIS`` triangles, or when
    ``time_budget_s`` seconds are already spent (a candidate that FAILED never counts as a first).

    ``weld`` (default on) merges seam-split vertices by distance first (``kitbash.weld_by_distance``):
    the glTF importer splits every UV seam, and Decimate tears split shells into shards.
    ``stuck_fallback=False`` makes a stuck voxel raise instead of switching to scan (auto uses it: scan is its next candidate).
    ``planar_deg`` dissolves near-coplanar faces before collapsing (see ``_decimate``).

    Watchdog: every stage prints a heartbeat (``[optimize] <method> | <stage> (+Ns)``) and a hard deadline of
    ``candidate_s`` seconds (``None`` = unlimited) is checked at each stage and loop pass; passing it raises
    ``StageTimeout`` naming the stage. ``auto`` catches that per candidate and falls back to collapse when none finishes.

    Returns (method actually run, fallback reason or None).
    """
    if method not in (*METHODS, "auto"):
        raise ValueError(f"method must be one of {(*METHODS, 'auto')}")
    if _tris(obj) <= target:
        return ("voxel" if method == "auto" else method), None
    if weld:
        n = kitbash.weld_by_distance(obj)
        if n:
            print(f"[optimize] welded {n} seam-split vertices", flush=True)
    if method == "auto":
        return _auto(obj, target, high, planar_deg=planar_deg, time_budget_s=time_budget_s, candidate_s=candidate_s)
    _WD.start(method, candidate_s)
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
        _decimate(obj, target, planar_deg=planar_deg)
    elif method == "twopass":
        _decimate(obj, target * 2, planar_deg=planar_deg)
        _smooth_and_snap(obj, high, 3)
        _decimate(obj, target, planar_deg=planar_deg)
        _smooth_and_snap(obj, high, 2)
    elif method == "scan":
        _scan(obj, target)
    elif method == "voxel":
        keep = obj.data.copy()
        try:
            _voxel(obj, _diag(obj) / 400)
            _smooth_and_snap(obj, high, 2)
            _decimate(obj, target, planar_deg=planar_deg)
            _smooth_and_snap(obj, high, 2)
            bpy.data.meshes.remove(keep)
        except RuntimeError as e:
            if not stuck_fallback or "decimation stuck" not in str(e):
                bpy.data.meshes.remove(keep)
                raise
            reason = f"voxel failed: {e}"
            print(f"[optimize] {reason}, falling back to scan", flush=True)
            stuck = obj.data
            obj.data = keep
            bpy.data.meshes.remove(stuck)
            _scan(obj, target)
            method = "scan"
    _WD.beat("clean")
    _clean(obj)
    return method, reason


def _auto(obj: Any, target: int, high: Any, *, planar_deg: float | None = None, time_budget_s: float | None = None,
          candidate_s: float | None = CANDIDATE_S) -> tuple[str, str | None]:
    """Try each of AUTO_CANDIDATES on a copy of ``obj``, keep the best silhouette IoU (ties and failures favor the first).

    Every temporary object and mesh of a losing or failed candidate is removed, whatever the error.
    Later candidates are skipped once one has succeeded and it is good enough, the mesh is huge or
    the time budget is spent (see ``reduce_mesh``). Returns (method, reason): the reason says why
    earlier candidates failed when a later one won.
    """
    src = obj.data.copy()
    best: tuple[float, str, Any] | None = None
    scores: dict[str, str] = {}
    failures: list[str] = []
    t0 = time.time()
    tris_in = _tris(obj)
    try:
        for m in AUTO_CANDIDATES:
            if best is not None:
                skip = (f"first candidate scored {best[0]:.3f} >= {AUTO_GOOD_IOU}" if best[0] >= AUTO_GOOD_IOU
                        else f"{tris_in} tris > {AUTO_SLOW_TRIS}" if tris_in > AUTO_SLOW_TRIS
                        else f"time budget {time_budget_s} s spent" if time_budget_s is not None and time.time() - t0 > time_budget_s
                        else f"auto total {AUTO_TOTAL_S:.0f} s spent" if time.time() - t0 > AUTO_TOTAL_S
                        else None)
                if skip:
                    scores[m] = f"skipped: {skip}"
                    print(f"[optimize] auto: skipping {m} ({skip})", flush=True)
                    continue
            print(f"[optimize] auto: trying {m} ({time.time() - t0:.0f} s in)", flush=True)
            tmp = bpy.data.objects.new(f"{obj.name}_{m}", src.copy())
            tmp.matrix_world = obj.matrix_world
            bpy.context.scene.collection.objects.link(tmp)
            win = False
            try:
                reduce_mesh(tmp, target, m, high, weld=False, planar_deg=planar_deg, stuck_fallback=False, candidate_s=candidate_s)
                iou = _silhouette_iou([high], [tmp])
                scores[m] = f"{iou:.3f}"
                if best is None or iou > best[0] + 0.01:  # a clear win only: voxel is the safe default
                    if best is not None:
                        _drop(best[2])
                    best, win = (iou, m, tmp), True
            except Exception as e:  # a candidate may fail in many ways (stall, bmesh, remesh); auto must go on
                scores[m] = f"failed: {type(e).__name__}: {e}"
                failures.append(f"{m} {scores[m]}")
            finally:
                if not win:
                    _drop(tmp)
        if best is None:  # nothing finished (stall, deadline, crash): plain collapse is fast and always ends
            reason = f"auto: every candidate failed ({'; '.join(failures)}), fell back to collapse"
            print(f"[optimize] {reason}", flush=True)
            reduce_mesh(obj, target, "collapse", high, weld=False, planar_deg=planar_deg, candidate_s=None)  # obj still holds the source mesh
            obj["auto_scores"] = ", ".join(f"{k}={v}" for k, v in scores.items())
            return "collapse", reason
        old = obj.data
        obj.data = best[2].data.copy()
        _drop(best[2])
        if old.users == 0:
            bpy.data.meshes.remove(old)
    finally:
        bpy.data.meshes.remove(src)
    obj["auto_scores"] = ", ".join(f"{k}={v}" for k, v in scores.items())  # read by _optimize for the result
    print(f"[optimize] auto picked {best[1]}: {obj['auto_scores']}", flush=True)
    return best[1], ("; ".join(failures) or None)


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
    """Estimate VRAM in MB from "WxH" texture strings: 4 bytes per texel plus a one-third mip chain."""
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


def _qa(glb: str, budget: dict[str, int], max_bones: int | None = None, *, expect_nodes: str | None = None,
        max_draws: int | None = None) -> dict[str, Any]:
    """Run qa_glb.mjs on the exported GLB against the budget and return its parsed JSON report."""
    cmd = ["node", os.path.join(HERE, "qa_glb.mjs"), glb, "--json", "--max-tris", str(budget["tris"]),
           "--max-materials", str(budget["materials"]), "--max-tex", str(budget["tex"]),
           "--max-vram-mb", str(budget["vram"]), "--no-ground", "--long-axis", "any"]  # long cars and planes are fine
    if max_bones:
        cmd += ["--max-bones", str(max_bones)]
    if expect_nodes:
        cmd += ["--expect-nodes", expect_nodes]
    if max_draws:
        cmd += ["--max-draws", str(max_draws)]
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
    """Snapshot the bpy.data collections so later runs can remove datablocks this run created."""
    return {k: set(getattr(bpy.data, k)) for k in _DATA_KINDS}


def _remove_new(before: dict[str, set[Any]]) -> None:
    """Delete every datablock created since ``before`` (temporary parts, copies, bake images)."""
    for k in _DATA_KINDS:
        coll = getattr(bpy.data, k)
        for blk in [b for b in coll if b not in before[k]]:
            if k == "scenes" and len(coll) <= 1:
                continue
            coll.remove(blk, do_unlink=True) if k == "objects" else coll.remove(blk)


def _measure(src_meshes: Sequence[Any], final: Sequence[Any], out_dir: str, name: str, result: dict[str, Any]) -> None:
    """Before/after/compare renders, appearance delta and silhouette IoU, written into ``result``."""
    # studio_render hides every mesh it was not given (and restores them), so no manual hiding.
    pngs = [os.path.join(out_dir, f"{name}_{k}.png") for k in ("before", "after", "compare")]
    render_rig.studio_render(src_meshes, pngs[0], res=512, samples=32)
    render_rig.studio_render(final, pngs[1], res=512, samples=32)
    ra, rb = ref_match.load_image(pngs[0]), ref_match.load_image(pngs[1])
    ref_match.save_image(pngs[2], np.hstack([ra[..., :3], rb[..., :3]]))
    app = appearance.report(pngs[0], pngs[1])
    result.update(silhouette_iou=round(_silhouette_iou(src_meshes, final), 4),
                  appearance_delta=app["palette"].get("delta"), appearance_ratios=app["ratios"], pngs=pngs)


# --------------------------------------------------------------------------
# skinned path
# --------------------------------------------------------------------------
class _RestPose:
    """Context manager: armatures in REST pose with no action assigned and every action kept alive.

    The bake must see the rest pose, and the exporter only writes unassigned actions that have a
    fake user. Everything is restored on exit (pose position, assigned action, fake-user flags).
    """

    def __init__(self, arms: Sequence[Any]) -> None:
        """Remember the armatures, their pose mode and actions, and the timeline frame to restore on exit."""
        self.arms = list(arms)
        self.saved: list[tuple[Any, str, Any]] = []
        self.fake: list[tuple[Any, bool]] = []
        sc = bpy.context.scene
        self.frame = (sc.frame_current, sc.frame_subframe)  # pose_iou moves the timeline

    def __enter__(self) -> _RestPose:
        """Save state, keep every action alive with a fake user, and switch the armatures to rest pose."""
        for a in self.arms:
            self.saved.append((a, a.data.pose_position, a.animation_data.action if a.animation_data else None))
        self.fake = [(act, act.use_fake_user) for act in bpy.data.actions]
        for act in bpy.data.actions:
            act.use_fake_user = True
        self.rest()
        return self

    def rest(self) -> None:
        """Put the armatures into rest pose with no action, refreshing the depsgraph."""
        for a in self.arms:
            a.data.pose_position = "REST"
            if a.animation_data:
                a.animation_data.action = None
        bpy.context.view_layer.update()

    def __exit__(self, *exc: object) -> None:
        """Restore pose position, actions and the timeline frame saved on entry."""
        for a, pos, act in self.saved:
            a.data.pose_position = pos
            if act is not None:
                a.animation_data_create().action = act
            elif a.animation_data:
                a.animation_data.action = None
        bpy.context.scene.frame_set(self.frame[0], subframe=self.frame[1])
        for act, fk in self.fake:
            if act.name in bpy.data.actions:
                act.use_fake_user = fk
        bpy.context.view_layer.update()


def _decimate_skinned(obj: Any, target: int) -> None:
    """Collapse ``obj`` to ``target`` triangles with its Armature modifier and vertex groups kept (weights interpolate).

    The Decimate modifier is moved to index 0 (the only place Blender applies it correctly under a deform modifier).
    """
    vl = bpy.context.view_layer
    for _ in range(5):
        cur = _tris(obj)
        if cur <= target:
            return
        m = obj.modifiers.new("collapse", "DECIMATE")
        m.decimate_type = "COLLAPSE"
        m.ratio = max(min(target * 0.97 / cur, 1.0), 0.002)
        m.use_collapse_triangulate = True
        vl.objects.active = obj
        with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj]):
            bpy.ops.object.modifier_move_to_index(modifier=m.name, index=0)
            bpy.ops.object.modifier_apply(modifier=m.name)
    if _tris(obj) > target:
        raise RuntimeError(f"decimation stuck at {_tris(obj)} tris (target {target}) on skinned mesh {obj.name!r}")


def _clean_weights(obj: Any) -> None:
    """glTF keeps 4 joints per vertex: limit and renormalize so the exporter does not drop weight silently."""
    bpy.context.view_layer.objects.active = obj
    with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj]):
        bpy.ops.object.vertex_group_limit_total(group_select_mode="BONE_DEFORM", limit=4)
        bpy.ops.object.vertex_group_normalize_all(group_select_mode="BONE_DEFORM", lock_active=False)


def _bake_pose(objs: Sequence[Any], tag: str) -> list[Any]:
    """Evaluate (deform) ``objs`` at the current frame into plain static mesh objects, linked to the scene."""
    dg = bpy.context.evaluated_depsgraph_get()
    out = []
    for o in objs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
        me.transform(o.matrix_world)
        ob = bpy.data.objects.new(f"{tag}_{o.name}", me)
        bpy.context.scene.collection.objects.link(ob)
        out.append(ob)
    return out


def _rig_actions(arms: Sequence[Any]) -> list[Any]:
    """Actions that drive these armatures: assigned, in an NLA strip, or with F-curves on their bones (not any action in the file)."""
    bones = {b.name for a in arms for b in a.data.bones}
    mine: list[Any] = []
    for act in bpy.data.actions:
        paths: list[str] = []
        for layer in getattr(act, "layers", []):  # Blender 4.4+ layered actions
            for strip in layer.strips:
                for bag in getattr(strip, "channelbags", []):
                    paths += [fc.data_path for fc in bag.fcurves]
        paths += [fc.data_path for fc in getattr(act, "fcurves", [])]
        if any(m in bones for p in paths for m in re.findall(r'^pose\.bones\["([^"]+)"\]', p)):
            mine.append(act)
    return mine


def pose_iou(arms: Sequence[Any], highs: Sequence[Any], lows: Sequence[Any], max_actions: int = 3) -> dict[str, float]:
    """Silhouette IoU original vs reduced at rest and at the middle frame of up to ``max_actions`` actions.

    Both are evaluated through their armature into static copies first, because ``ref_match.render_silhouette``
    draws in a throwaway scene without the armature (a deformed mesh would render undeformed).
    Leaves the armatures REST with no action; the caller restores.
    """
    scene = bpy.context.scene
    poses: list[tuple[str, Any, int]] = [("rest", None, scene.frame_current)]
    for act in sorted(_rig_actions(arms), key=lambda x: x.name)[:max_actions]:
        poses.append((act.name, act, int((act.frame_range[0] + act.frame_range[1]) / 2)))
    res: dict[str, float] = {}
    for label, act, frame in poses:
        for a in arms:
            a.data.pose_position = "REST" if act is None else "POSE"
            a.animation_data_create().action = act
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        a_, b_ = _bake_pose(highs, "pose_hi"), _bake_pose(lows, "pose_lo")
        try:
            res[label] = round(_silhouette_iou(a_, b_), 4)
        finally:
            for o in (*a_, *b_):
                me = o.data
                bpy.data.objects.remove(o, do_unlink=True)
                bpy.data.meshes.remove(me)
    return res


def _optimize_skinned(arms: list[Any], meshes: list[Any], bud: dict[str, int], budget: str, out_dir: str, name: str,
                      atlas: int, measure: bool, weld: bool, max_bones: int | None) -> dict[str, Any]:
    """Skinned counterpart of ``_optimize`` (see ``optimize_to_budget``)."""
    os.makedirs(out_dir, exist_ok=True)
    bpy.context.view_layer.update()
    before = kitbash.report(meshes)
    src_tris = {m: _tris(m) for m in meshes}
    before_tris = sum(src_tris.values())
    for m in meshes:
        if not m.material_slots or any(sl.material is None for sl in m.material_slots):
            raise ValueError(f"{m.name!r} needs a material in every slot to be baked")
    groups: dict[tuple[str, ...], list[Any]] = {}
    for m in meshes:
        groups.setdefault(tuple(sorted({sl.material.name for sl in m.material_slots})), []).append(m)
    while len(groups) > bud["materials"]:  # merge the two smallest OPAQUE groups into one atlas (glass/cut groups cannot be baked)
        opaque = sorted((k for k, ms in groups.items() if all(_material_class(sl.material) == "opaque" for m in ms for sl in m.material_slots)),
                        key=lambda k: sum(src_tris[m] for m in groups[k]))
        if len(opaque) < 2:
            raise ValueError(f"{len(groups)} material groups exceed the budget of {bud['materials']} and cannot be merged (glass or alpha-cut): merge the rig's materials first")
        k1, k2 = opaque[:2]
        groups[k1 + k2] = groups.pop(k1) + groups.pop(k2)
        print(f"[optimize] merged material groups {k1} + {k2} into one atlas", flush=True)
    cache: dict[tuple[int, int, int], Any] = {}
    lows: list[Any] = []
    gstats: dict[str, Any] = {}
    bake_s = 0.0
    with _RestPose(arms):
        for gi, (key, highs) in enumerate(groups.items()):
            share = sum(src_tris[h] for h in highs) / max(before_tris, 1)
            target = max(int(bud["tris"] * share * 0.98), 64)
            copies = []
            for h in highs:
                c = h.copy()
                c.data = h.data.copy()
                c.name = f"{name}_g{gi}"
                bpy.context.scene.collection.objects.link(c)
                copies.append(c)
            for o in bpy.context.view_layer.objects:
                o.select_set(False)
            for c in copies:
                c.select_set(True)
            bpy.context.view_layer.objects.active = copies[0]
            if len(copies) > 1:
                bpy.ops.object.join()  # same armature modifier; vertex groups merge by name
            low = bpy.context.view_layer.objects.active
            low.name = f"{name}_g{gi}"
            welded = kitbash.weld_by_distance(low) if weld else 0
            cls = {_material_class(sl.material) for sl in low.material_slots}
            _decimate_skinned(low, target)
            smooth_by_angle(low)
            info: dict[str, Any] = {"materials": list(key), "welded": welded, "high_tris": sum(src_tris[h] for h in highs), "target": target}
            if cls == {"opaque"}:
                while low.data.uv_layers:
                    low.data.uv_layers.remove(low.data.uv_layers[0])
                auto_uv(low, angle_limit=1.5, island_margin=0.004)  # wide angle: few big islands (the default gave a mosaic)
                size = min(atlas, max(128, 2 ** round(math.log2(atlas * math.sqrt(share)))))
                t0 = time.time()
                res = bake_high_to_low(highs, low, size, out_dir, maps=("base", "normal", "orm"), name=f"{name}_g{gi}")
                bake_s += time.time() - t0
                info.update(atlas=size, bake={k: v for k, v in res["stats"].items() if isinstance(v, (int, float))})
            else:  # glass / alpha-cut parts keep their material (textures shrunk), nothing is baked
                for sl in low.material_slots:
                    sl.material = sl.material.copy()
                    _shrink_images(sl.material, atlas, cache)
            _clean_weights(low)
            info["low_tris"] = _tris(low)
            gstats[str(gi)] = info
            lows.append(low)
        if sum(_tris(o) for o in lows) > bud["tris"]:
            raise ValueError(f"{len(lows)} material groups need more than the {bud['tris']}-triangle budget at the 64-triangle minimum each")
        glb = os.path.join(out_dir, f"{name}.glb")
        info_e = export_glb([*arms, *lows], glb)
        qa = _qa(info_e["optimized"], bud, max_bones)
        result: dict[str, Any] = {
            "budget": budget, "method_used": "skinned-collapse", "fallback_reason": None, "uv_kept": False,
            "glb": info_e["optimized"], "qa": qa, "pass": qa["pass"],
            "before": {"tris": before_tris, "materials": len(before["materials"]), "textures": before["textures"], "bbox_m": before["bbox_m"]},
            "after": {"tris": sum(_tris(o) for o in lows), "materials": qa["materials"], "textures": qa["textures"],
                      "vram_mb": qa["vramMb"], "glb_kb": round(info_e["opt_kb"], 1), "bbox_m": qa["bboxMeters"]},
            "cards": 0, "auto_scores": None, "bake_seconds": round(bake_s, 1), "bake_stats": {},
            "silhouette_iou": None, "appearance_delta": None, "appearance_ratios": None, "pngs": [],
            "skinned": {"armatures": [a.name for a in arms], "bones": sum(len(a.data.bones) for a in arms),
                        "groups": gstats, "actions": sorted(a.name for a in _rig_actions(arms)), "pose_iou": None},
        }
        if measure:
            _measure(meshes, lows, out_dir, name, result)
            poses = pose_iou(arms, meshes, lows)
            result["skinned"]["pose_iou"] = poses
            result["silhouette_iou"] = round(min([result["silhouette_iou"], *poses.values()]), 4)
    return result



# --------------------------------------------------------------------------
# articulated props: keep the parts
# --------------------------------------------------------------------------
THIN_KEEP_TRIS = 300  # a part this small is left exactly as imported (nothing worth reducing)
THIN_ASPECT = 6.0  # longest / middle bbox extent: a slender bar or rod at least this long for its width ...
THIN_MAX_TRIS = 1000  # ... with at most this many triangles is left alone: collapsing a 6 mm bar to 25% kept only 53% of its volume


def _is_thin(obj: Any) -> bool:
    """True for a part that decimation would only damage: tiny, or a slender bar/rod that is already lean."""
    tris = _tris(obj)
    if tris <= THIN_KEEP_TRIS:
        return True
    d = sorted(obj.dimensions)
    return d[2] / max(d[1], 1e-9) >= THIN_ASPECT and tris <= THIN_MAX_TRIS


def _part_targets(parts: dict[str, Any], budget_tris: int, targets: dict[str, int] | None) -> dict[str, int]:
    """Triangle target per part: thin parts keep their count, the rest share what is left in proportion to their source triangles."""
    tri = {n: _tris(o) for n, o in parts.items()}
    kept = {n for n, o in parts.items() if _is_thin(o)}
    out = {n: tri[n] for n in kept}
    left = max(budget_tris - sum(out.values()), 64 * max(len(parts) - len(kept), 1))
    big = {n: t for n, t in tri.items() if n not in kept}
    for n, t in big.items():
        out[n] = min(t, max(int(left * t / max(sum(big.values()), 1)), 64))
    if targets:
        unknown = set(targets) - set(parts)
        if unknown:
            raise ValueError(f"targets names {sorted(unknown)} are not parts ({sorted(parts)})")
        out.update({n: min(int(t), tri[n]) for n, t in targets.items()})
    return out


def optimize_parts(
    parts: dict[str, Any],
    *,
    budget: str = "hero",
    out_dir: str,
    name: str,
    targets: dict[str, int] | None = None,
    method: str = "collapse",
    atlas: int | None = None,
    max_materials: int | None = None,
    measure: bool = True,
    keep_work: bool = False,
) -> dict[str, Any]:
    """Optimize an articulated prop part by part and export ``<out_dir>/<name>.glb`` (+ ``.opt.glb``) with the node tree intact.

    ``parts`` maps the exported node NAME to a mesh object whose origin already sits at its joint (parent them in a chain with
    clean local transforms; Empty parents are kept). Each part is reduced on its own copy (``reduce_mesh``, default ``collapse``:
    keeps UVs and the part's own material), so names, parent links, origins and local transforms are exactly the source's, and
    ``optimize_to_budget(keep_parts=True)`` is the same call with the objects' own names. Parts that are thin bars or tiny
    (``_is_thin``) are never decimated; the others share the budget's triangles in proportion to their size, or take
    ``targets[name]``. There is no atlas bake: every part keeps its material (textures shrunk to ``atlas`` px, power-of-two),
    emission and all. gltf-transform runs without quantization (``export_glb(keep_nodes=True)``) so leaf-node pivots stay
    at their joints, and ``qa_glb.mjs --expect-nodes`` makes the QA fail if a part or a parent is lost.

    Returns ``plan="parts"``, the QA report, the node tree (``nodes``: name, parent, translation, rotation, scale straight from the
    exported file) and per part ``{"tris_before", "tris_after", "kept", "silhouette_iou"}``. Sources are left unchanged.
    """
    if budget not in BUDGETS:
        raise ValueError(f"budget must be one of {sorted(BUDGETS)}")
    if method not in (*METHODS, "auto"):
        raise ValueError(f"method must be one of {(*METHODS, 'auto')}")
    if not parts:
        raise ValueError("optimize_parts needs at least one part")
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", name) or name in (".", ".."):
        raise ValueError(f"name {name!r} must match [A-Za-z0-9_.-]+ (no path separators)")
    for n, o in parts.items():
        if o.type != "MESH":
            raise ValueError(f"part {n!r} ({o.name!r}) is a {o.type}, not a mesh")
    if len(set(parts.values())) != len(parts):
        raise ValueError("the same object is listed under two part names")
    bud = dict(BUDGETS[budget])
    if max_materials:
        bud["materials"] = max_materials
    atlas = min(1024, bud["tex"]) if atlas is None else atlas
    if atlas < 64 or atlas & (atlas - 1) or atlas > bud["tex"]:
        raise ValueError(f"atlas {atlas} must be a power of two <= the {budget} texture cap {bud['tex']}")
    mats = {s.material for o in parts.values() for s in o.material_slots if s.material}
    if len(mats) > bud["materials"]:
        raise ValueError(f"{len(mats)} materials over the {budget} cap of {bud['materials']}: share materials between parts or pass max_materials")
    plan_t = _part_targets(parts, bud["tris"], targets)
    # Everything between a part and the scene root is exported too (empties as joints), in the same order and hierarchy.
    chain: list[Any] = []
    for o in parts.values():
        a: Any = o
        while a is not None:
            if a not in chain:
                chain.append(a)
            a = a.parent
    for a in chain:
        if a.type not in ("MESH", "EMPTY"):
            raise ValueError(f"{a.name!r} ({a.type}) sits in the part hierarchy: only meshes and empties can be exported as parts")
    names = {o: n for n, o in parts.items()}
    for a in chain:
        names.setdefault(a, a.name)
    os.makedirs(out_dir, exist_ok=True)
    snap = _snapshot()
    saved_names = {a: a.name for a in chain}
    for a in chain:  # free the names for the copies; restored in finally
        a.name = f"{a.name}__src"
    cache: dict[tuple[int, int, int], Any] = {}
    mat_cache: dict[Any, Any] = {}
    copies: dict[Any, Any] = {}
    report: dict[str, Any] = {}
    try:
        dg = bpy.context.evaluated_depsgraph_get()
        bpy.context.view_layer.update()
        for a in chain:
            if a.type == "MESH":
                me = bpy.data.meshes.new_from_object(a.evaluated_get(dg), depsgraph=dg)  # modifiers and shape keys baked, local space
                c = bpy.data.objects.new(names[a], me)
                idx = [p.material_index for p in me.polygons]
                me.materials.clear()
                for s_ in a.material_slots:  # same slot layout, private material copies with shrunk images
                    m = s_.material
                    if m is not None and m not in mat_cache:
                        mc = m.copy()
                        mc.use_nodes = True
                        kitbash.ensure_principled(mc)
                        _shrink_images(mc, atlas, cache)
                        mat_cache[m] = mc
                    me.materials.append(mat_cache.get(m))
                for poly, i in zip(me.polygons, idx, strict=True):
                    poly.material_index = i
            else:
                c = a.copy()
                c.name = names[a]
            bpy.context.scene.collection.objects.link(c)
            copies[a] = c
        for a, c in copies.items():  # same hierarchy, local transforms and parent inverse as the source
            c.parent = copies.get(a.parent) if a.parent is not None else None
            c.matrix_parent_inverse = a.matrix_parent_inverse.copy()
            c.matrix_basis = a.matrix_basis.copy()
        bpy.context.view_layer.update()
        for n, o in parts.items():
            c = copies[o]
            before = _tris(o)
            kept = plan_t[n] >= before
            iou = 1.0
            if not kept:
                _WD.start(n, CANDIDATE_S)
                reduce_mesh(c, plan_t[n], method, o, weld=False, planar_deg=None)
                smooth_by_angle(c, 0.6)
                if measure:
                    iou = round(_silhouette_iou([o], [c]), 4)
            report[n] = {"tris_before": before, "tris_after": _tris(c), "kept": kept, "silhouette_iou": iou}
        glb = os.path.join(out_dir, f"{name}.glb")
        info = export_glb(list(copies.values()), glb, keep_nodes=True)
        # JSON object form: names may contain "," or ":"; qa_glb.mjs sanitizes them the way GLTFLoader does
        expect = json.dumps({c.name: (c.parent.name if c.parent is not None else None) for c in copies.values()})
        qa = _qa(info["optimized"], bud, expect_nodes=expect, max_draws=max(8, len(parts) + 2))
        tris_after = sum(r["tris_after"] for r in report.values())
        return {
            "plan": "parts", "budget": budget, "glb": info["optimized"], "qa": qa, "pass": qa["pass"], "parts": report,
            "nodes": qa.get("nodes", []),
            "before": {"tris": sum(r["tris_before"] for r in report.values())},
            "after": {"tris": tris_after, "materials": qa["materials"], "textures": qa["textures"], "vram_mb": qa["vramMb"],
                      "glb_kb": round(info["opt_kb"], 1), "bbox_m": qa["bboxMeters"]},
            "silhouette_iou": min([r["silhouette_iou"] for r in report.values()]),
        }
    finally:
        if not keep_work:
            _remove_new(snap)
        else:  # the kept working copies hold the part names: move them aside so the sources get their own names back (no ".001")
            for c in copies.values():
                c.name = f"{c.name}__work"
        for a, n in saved_names.items():
            a.name = n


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
    keep_uv: bool | None = None,
    method: str | None = None,
    max_input_tris: int = MAX_INPUT_TRIS,
    measure: bool = True,
    keep_work: bool = False,
    clearcoat: tuple[float, float] | None = None,
    weld: bool = True,
    planar_deg: float | None = None,
    time_budget_s: float | None = None,
    skinned: bool | None = None,
    max_bones: int | None = None,
    max_materials: int | None = None,
    plan: str = "auto",
    edit_maps: Callable[[dict[str, np.ndarray]], dict[str, np.ndarray] | None] | None = None,
    keep_parts: bool = False,
) -> dict[str, Any]:
    """Optimize ``objs`` to ``budget`` and export ``<out_dir>/<name>.opt.glb``.

    ``plan``: ``"auto"`` (default) takes the repack fast path when the model is already inside the budget (triangles,
    materials, texture VRAM at ``atlas`` px): NO decimation and NO re-bake, the UVs stay byte-identical (``res["uv_digest"]``),
    textures are only resized to power-of-two <= ``atlas``, unused maps dropped and separate roughness/metallic(/AO) images
    packed into one ORM; otherwise it reduces and bakes. ``"repack"`` demands the fast path (ValueError when the model does
    not fit), ``"bake"`` always reduces and bakes. ``res["plan"]`` says which ran. ``edit_maps`` (see ``bake_high_to_low``) edits
    the baked maps in numpy before they are written, so it forces the bake (``plan="repack"`` with it is a ValueError).
    Emission survives either way (an emissive map or strength; a strength above 1 exports KHR_materials_emissive_strength).
    ``keep_parts=True`` (articulated props with joints) runs ``optimize_parts`` on the mesh objects under their own names instead:
    no joining, no bake, node hierarchy, names and origins kept; only ``budget``, ``out_dir``, ``name``, ``method`` (default
    collapse), ``atlas``, ``max_materials``, ``measure`` and ``keep_work`` apply (anything else raises ValueError).

    Passing ``method``, ``keep_uv``, ``planar_deg``, ``clearcoat`` or ``time_budget_s`` for a rig is a ValueError (they would be ignored).
    ``weld`` merges seam-split vertices by distance before reducing (glTF imports; see ``reduce_mesh``).
    ``planar_deg=6`` dissolves near-coplanar faces first so architecture keeps flat walls and roofs.
    ``time_budget_s`` stops ``method="auto"`` from starting a second candidate once that many seconds
    are spent (it is also skipped above ``AUTO_SLOW_TRIS`` or when the first scores ``AUTO_GOOD_IOU``);
    ``method="voxel"`` falls back to scan on a stuck decimation and says so in ``fallback_reason``.

    Rigged meshes (``skinned=None`` detects them from Armature modifiers/parents; ``True`` demands them,
    ``False`` refuses them): pass the meshes and their armature. Per material group the mesh copies are
    welded, collapsed with the Armature modifier and vertex groups kept (weights interpolated, limited to
    4 joints, renormalized), re-UVed and baked from the ORIGINAL at REST pose, and exported with the
    armature and every action (``use_fake_user`` is set while running, then restored). The result adds
    ``skinned`` (bones, groups, actions, ``pose_iou``: silhouette IoU original vs reduced at rest and at
    mid-frame of up to 3 actions). ``max_bones`` is passed to qa_glb ``--max-bones``. ``max_materials`` overrides the budget's
    material cap; a rig with more opaque material groups than that gets its smallest groups merged into one atlas. Refused with ValueError:
    no armature or bones, no vertex groups, groups that match no bone, a mix of static and skinned meshes.

    ``clearcoat=(weight, roughness)`` adds a clear coat to the baked material
    (car paint); the bake itself cannot carry one. ``method`` may be "auto".

    Returns before/after numbers, the qa_glb report (``qa``, with ``pass``), the
    GLB path, ``method_used`` / ``fallback_reason``, ``uv_kept`` and (when
    ``measure``) silhouette IoU, appearance delta and render PNGs. The source
    objects are left unchanged, and every temporary object, mesh, material and
    image is removed afterwards (also on failure) unless ``keep_work``.
    Raises ValueError for unusable rigs (see above), an empty selection, a bad budget,
    ``name``, ``max_tris``, ``method`` or ``atlas`` (default 1024, capped by the budget), too many input triangles,
    or a material/atlas combination the budget cannot pass.
    """
    _WD.start("setup", None)  # the watchdog is module-global: drop any deadline a previous call left armed
    if budget not in BUDGETS:
        raise ValueError(f"budget must be one of {sorted(BUDGETS)}")
    if keep_parts:
        extra = {"max_tris": max_tris, "keep_uv": keep_uv, "clearcoat": clearcoat, "planar_deg": planar_deg, "time_budget_s": time_budget_s,
                 "skinned": skinned, "max_bones": max_bones, "edit_maps": edit_maps}
        bad = [k for k, v in extra.items() if v is not None]
        if bad or plan != "auto" or not weld:
            raise ValueError(f"keep_parts=True keeps every part as is and never bakes: {', '.join(bad) or 'plan/weld'} would be ignored, do not pass them")
        total = sum(len(o.data.polygons) for o in objs if o.type == "MESH")
        if total > max_input_tris:
            raise ValueError(f"{total} source polygons exceed max_input_tris={max_input_tris}: decimate the source first or raise the cap")
        return optimize_parts({o.name: o for o in objs if o.type == "MESH"}, budget=budget, out_dir=out_dir, name=name,
                              method=method or "collapse", atlas=atlas, max_materials=max_materials, measure=measure, keep_work=keep_work)
    if plan not in ("auto", "bake", "repack"):
        raise ValueError(f"plan must be 'auto', 'bake' or 'repack', got {plan!r}")
    if plan == "repack" and edit_maps is not None:
        raise ValueError("plan='repack' never bakes, so edit_maps would be ignored: use plan='bake' or 'auto'")
    if method is not None and method not in (*METHODS, "auto"):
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
    arms, skinned_meshes = _rig_of(objs)
    if skinned is False and skinned_meshes:
        raise ValueError(f"{skinned_meshes[0].name!r} is skinned but skinned=False was given")
    if skinned is True and not skinned_meshes:
        raise ValueError("skinned=True but no mesh has an Armature modifier or armature parent")
    if skinned_meshes:
        _check_rig(arms, skinned_meshes, [o for o in objs if o.type == "MESH" and o not in skinned_meshes])
        ignored = [n for n, v in (("method", method), ("keep_uv", keep_uv), ("planar_deg", planar_deg), ("clearcoat", clearcoat),
                                  ("time_budget_s", time_budget_s)) if v is not None]
        if ignored:
            raise ValueError(f"the skinned path always welds, collapses with the rig kept and re-bakes a fresh atlas: {', '.join(ignored)} would be ignored, do not pass them")
        total = sum(len(o.data.polygons) for o in skinned_meshes)
        if total > max_input_tris:
            raise ValueError(f"{total} source polygons exceed max_input_tris={max_input_tris}: decimate the source first or raise the cap")
    method = method or "voxel"
    keep_uv = True if keep_uv is None else keep_uv
    if planar_deg is not None and not (isinstance(planar_deg, (int, float)) and 0 < planar_deg <= 45):
        raise ValueError(f"planar_deg must be in (0, 45] degrees, got {planar_deg!r}")
    if time_budget_s is not None and not (isinstance(time_budget_s, (int, float)) and time_budget_s > 0):
        raise ValueError(f"time_budget_s must be positive, got {time_budget_s!r}")
    if max_bones is not None and (isinstance(max_bones, bool) or not isinstance(max_bones, int) or max_bones <= 0):
        raise ValueError(f"max_bones must be a positive int, got {max_bones!r}")
    if max_materials is not None and (isinstance(max_materials, bool) or not isinstance(max_materials, int) or max_materials <= 0):
        raise ValueError(f"max_materials must be a positive int, got {max_materials!r}")
    if max_materials:
        bud["materials"] = max_materials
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
        if skinned_meshes:
            if plan == "repack" or edit_maps is not None:
                raise ValueError("the skinned path always re-bakes at rest pose: plan='repack' and edit_maps are not supported for rigs")
            res = _optimize_skinned(arms, skinned_meshes, bud, budget, out_dir, name, atlas, measure, weld, max_bones)
            res["plan"] = "bake"
            return res
        return _optimize(objs, bud, budget, out_dir, name, atlas, keep_uv, method, max_input_tris, measure, clearcoat,
                         weld, planar_deg, time_budget_s, plan, edit_maps)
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
              keep_uv: bool, method: str, max_input_tris: int, measure: bool, clearcoat: tuple[float, float] | None,
              weld: bool = True, planar_deg: float | None = None, time_budget_s: float | None = None, plan: str = "auto",
              edit_maps: Callable[[dict[str, np.ndarray]], dict[str, np.ndarray] | None] | None = None) -> dict[str, Any]:
    """Core pipeline: reduce, bake and export objs as one GLB, QA it, and return the report dict."""
    os.makedirs(out_dir, exist_ok=True)
    bpy.context.view_layer.update()  # freshly created/moved objects have stale matrix_world
    before = kitbash.report(list(objs))
    src_meshes = [o for o in objs if o.type == "MESH"]
    cache: dict[tuple[int, int, int], Any] = {}
    high = _prepare(objs, name, max_input_tris, cache)
    before_tris = _tris(high)  # evaluated (modifiers applied), unlike report()
    if plan != "bake" and (plan == "repack" or edit_maps is None):
        why = _repack_fit(high, bud, atlas, before_tris)
        if why is None:
            print(f"[optimize] plan repack: already inside the {budget} budget, no reduction and no bake", flush=True)
            return _repack(high, bud, budget, out_dir, name, atlas, clearcoat, measure, before, before_tris, src_meshes, cache)
        if plan == "repack":
            raise ValueError(f"plan='repack' needs a model already inside the budget: {why}")
        print(f"[optimize] plan bake: {why}", flush=True)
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
            if weld:
                kitbash.weld_by_distance(o)
            _WD.start("kept", None)  # no deadline: a limit left over from an earlier stage must not fire here
            _decimate(o, max(kept_share // max(len(kept), 1), 32), planar_deg=planar_deg)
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
        method_used, fallback = reduce_mesh(low, max(bud["tris"] - sum(_tris(o) for o in kept.values()), 64), method, op,
                                              weld=weld, planar_deg=planar_deg, time_budget_s=time_budget_s)
        low_scores = low.get("auto_scores")
        smooth_by_angle(low)
        uv_kept = method_used == "collapse" and keep_uv and mats == 1 and 0 <= uv_overlap(low) < 0.05
        if not uv_kept:
            while low.data.uv_layers:
                low.data.uv_layers.remove(low.data.uv_layers[0])  # merged materials / overlapping UVs: fresh atlas
            auto_uv(low)
        t0 = time.time()
        res = bake_high_to_low([op], low, atlas, out_dir, name=name, edit_maps=edit_maps)
        bake_s = time.time() - t0
        stats = res["stats"]
        final.insert(0, low)
        if clearcoat is not None:  # the bake produces a fresh material: put the lacquer on it (KHR_materials_clearcoat)
            kitbash.set_clearcoat(low.material_slots[0].material, *clearcoat)
    glb = os.path.join(out_dir, f"{name}.glb")
    info = export_glb(final, glb)
    qa = _qa(info["optimized"], bud)

    result: dict[str, Any] = {
        "plan": "bake", "budget": budget, "method_used": method_used, "fallback_reason": fallback, "uv_kept": uv_kept,
        "glb": info["optimized"], "qa": qa, "pass": qa["pass"],
        "before": {"tris": before_tris, "materials": len(before["materials"]),
                   "textures": before["textures"], "bbox_m": before["bbox_m"]},
        "after": {"tris": sum(_tris(o) for o in final), "materials": qa["materials"], "textures": qa["textures"],
                  "vram_mb": qa["vramMb"], "glb_kb": round(info["opt_kb"], 1), "bbox_m": qa["bboxMeters"]},
        "cards": cards, "auto_scores": low_scores, "bake_seconds": round(bake_s, 1), "bake_stats": stats,
        "silhouette_iou": None, "appearance_delta": None, "appearance_ratios": None, "pngs": [],
    }
    if measure:
        _measure(src_meshes, final, out_dir, name, result)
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
    ap.add_argument("--method", default=None, choices=(*METHODS, "auto"), help="auto: try voxel and scan, keep the better silhouette")
    ap.add_argument("--atlas", type=int, help="map size in px (power of two); default 1024 or the budget cap")
    ap.add_argument("--height", type=float, help="normalize to this height in meters first")
    ap.add_argument("--clearcoat", nargs=2, type=float, metavar=("WEIGHT", "ROUGHNESS"), help="clear coat on the baked material, e.g. 1.0 0.05")
    ap.add_argument("--length", type=float, help="normalize the longest extent to this many meters (cars)")
    ap.add_argument("--long-axis", choices=("X", "Y", "Z", "any"), help="turn the model so its longest extent lies on this axis (any: no turn)")
    ap.add_argument("--rotate-z", type=float, default=0.0, help="extra turn about Z in degrees (multiple of 90)")
    ap.add_argument("--max-bones", type=int, help="rigged models: fail QA above this many joints")
    ap.add_argument("--max-materials", type=int, help="override the budget's material cap")
    ap.add_argument("--planar", type=float, help="planar dissolve angle in degrees before collapse (architecture: 6)")
    ap.add_argument("--time-budget", type=float, help="seconds before method auto stops starting more candidates")
    ap.add_argument("--no-weld", action="store_true", help="do not weld seam-split vertices before reducing")
    ap.add_argument("--plan", default="auto", choices=("auto", "bake", "repack"),
                    help="auto: repack (no decimation, no bake, UVs kept) when already inside the budget; bake: always reduce and bake")
    ap.add_argument("--hard-timeout", type=float, default=1500.0, help="seconds before the run is aborted with exit 124 naming the stuck stage (0 = off)")
    a = ap.parse_args(argv)
    kitbash.clean_scene()  # first: otherwise the default Cube is normalized and baked with the model
    timer = arm_hard_timeout(a.hard_timeout) if a.hard_timeout > 0 else None
    objs = kitbash.import_asset(a.src)
    kitbash.normalize(objs, target_height_m=a.height, length_m=a.length, long_axis=a.long_axis, rotate_z_deg=a.rotate_z)
    meshes = [o for o in bpy.data.objects if o.type in ("MESH", "ARMATURE")]  # a rig goes through with its armature
    name = a.name or os.path.basename(a.out.rstrip("/"))
    res = optimize_to_budget(meshes, budget=a.budget, out_dir=a.out, name=name, max_tris=a.max_tris, atlas=a.atlas,
                             method=a.method, max_input_tris=a.max_input_tris, weld=not a.no_weld, planar_deg=a.planar,
                             time_budget_s=a.time_budget, max_bones=a.max_bones, max_materials=a.max_materials,
                             clearcoat=tuple(a.clearcoat) if a.clearcoat else None, plan=a.plan)
    if timer is not None:
        disarm_hard_timeout(timer)
    print("OPTIMIZE_RESULT " + json.dumps(res, default=str))
    print("QA PASS" if res["pass"] else "QA FAIL: " + "; ".join(res["qa"]["failures"]))
    return 0 if res["pass"] else 2


if __name__ == "__main__":
    sys.exit(_cli(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []))
