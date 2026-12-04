"""Foliage cards: alpha-cut leaf quads that must be kept, not remeshed (Blender 5.3).

A scanned or photo-leaf tree is a trunk plus thousands of small alpha-cut cards
(material alpha MASK). Remeshing or decimating the cards destroys them, so the
optimizer keeps them as they are and only does what is safe here:

  - ``card_group_stats`` / ``is_card_group``: tell cards from big alpha-cut
    panels (a fence, a window sticker), which can still be decimated.
  - ``bleed_edges``: dilate the leaf colors into the fully transparent texels
    so mipmaps and filtering do not pull in dark fringes at the leaf edge.
  - ``recolor_cards``: hue/saturation/value variants (summer, autumn) of a leaf
    atlas; alpha is never touched, so the material stays MASK.
  - ``make_far_lod``: a far LOD under a triangle cap from every Nth card (cards = connected polygon groups) grown
    to keep the canopy's coverage, plus a decimated trunk.

Call from another Blender script after adding this directory to sys.path.
shortcut: far LOD cards keep their own UVs and are grown about their center
(no billboard impostor bake); upgrade to a baked impostor if the far canopy
needs to look right from every side.
"""

from __future__ import annotations

import math
import os
import sys
import warnings
from collections.abc import Sequence
from typing import Any

import bmesh  # type: ignore[import-not-found]
import bpy  # type: ignore[import-not-found]
import numpy as np
from mathutils import Vector  # type: ignore[import-not-found]

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kitbash  # noqa: E402

CARD_AREA_RATIO = 3e-3  # median triangle area / (bbox diagonal)^2 below this = small card
MIN_CARD_TRIS = 16  # fewer triangles than this is a panel, not a canopy


def card_group_stats(obj: Any) -> dict[str, float]:
    """Triangle count and median triangle area relative to the object's bbox diagonal squared."""
    me = obj.data
    n = len(me.polygons)
    if n == 0:
        return {"tris": 0, "area_ratio": math.inf}
    area = np.empty(n, dtype=np.float32)
    total = np.empty(n, dtype=np.int32)
    me.polygons.foreach_get("area", area)
    me.polygons.foreach_get("loop_total", total)
    tri_area = area / np.maximum(total - 2, 1)  # per triangle
    scale = abs(np.linalg.det(np.array(obj.matrix_world.to_3x3()))) ** (1 / 3)  # area is local; bbox is world
    lo, hi = kitbash.world_bbox([obj])
    diag2 = max((hi - lo).length_squared, 1e-12)
    return {"tris": int(np.maximum(total - 2, 0).sum()), "area_ratio": float(np.median(tri_area) * scale**2 / diag2)}


def is_card_group(obj: Any) -> bool:
    """True for an alpha-cut mesh made of many small triangles (leaf cards), judged by size not by name.

    The caller has already decided the material is alpha-cut. Heuristic: at
    least ``MIN_CARD_TRIS`` triangles whose median area is under
    ``CARD_AREA_RATIO`` of the bbox diagonal squared.
    """
    s = card_group_stats(obj)
    return s["tris"] >= MIN_CARD_TRIS and s["area_ratio"] < CARD_AREA_RATIO


def bleed_edges(image: Any, cutoff: float = 0.5, iterations: int = 24) -> int:
    """Dilate opaque colors into texels with alpha below ``cutoff`` (in place); returns texels filled.

    Colors only: alpha is left exactly as it was, so the cut-out shape is the
    same. Each pass fills the transparent texels that touch a known texel with
    the average of those neighbors.
    """
    w, h = image.size
    px = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    rgb, known = px[..., :3].copy(), px[..., 3] >= cutoff
    start = int(known.sum())
    if start == 0:
        return 0
    for _ in range(iterations):
        if known.all():
            break
        acc = np.zeros_like(rgb)
        cnt = np.zeros(known.shape, dtype=np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            k = np.roll(known, (dy, dx), (0, 1))
            acc += np.roll(rgb, (dy, dx), (0, 1)) * k[..., None]
            cnt += k
        grow = (~known) & (cnt > 0)
        rgb[grow] = acc[grow] / cnt[grow, None]
        known = known | grow
    px[..., :3] = rgb
    image.pixels.foreach_set(px.ravel())
    image.update()
    return int(known.sum()) - start


def recolor_cards(material: Any, hue_shift: float = 0.0, sat: float = 1.0, val: float = 1.0, keep_below_sat: float = 0.0) -> None:
    """Recolor a leaf atlas by hue (turns), saturation and value multipliers; alpha is untouched.

    Works on a COPY of the base color image (``kitbash.retint``). With
    ``keep_below_sat`` > 0, texels less saturated than that (twig brown, gray
    stems) keep their color: only the leaves change.
    """
    img = kitbash._socket_image(material, "Base Color")
    if img is None:
        raise ValueError(f"{material.name!r} has no base color image to recolor")
    w, h = img.size
    before = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(before)
    kitbash.retint(material, hue_shift, sat, val, bake=True)
    new = kitbash._socket_image(material, "Base Color")
    if keep_below_sat > 0 and new is not img:
        px = np.empty(w * h * 4, dtype=np.float32)
        new.pixels.foreach_get(px)
        b, p = before.reshape(-1, 4), px.reshape(-1, 4)
        keep = kitbash._rgb_to_hsv(b[:, :3])[:, 1] < keep_below_sat
        p[keep] = b[keep]
        new.pixels.foreach_set(p.ravel())
        new.update()


def _card_groups(cards: Sequence[Any]) -> list[tuple[Any, list[Any]]]:
    """(object, polygons of one card) for every card: polygons that share an EDGE form one card.

    Edges are compared by vertex position (0.01 mm), so a card the importer split along a UV seam is
    still one card. Cards that merely touch at a single point (a shared attach vertex) stay separate.
    A one-quad card is its own group; a curved 3-triangle card stays whole.
    """
    out: list[tuple[Any, list[Any]]] = []
    for o in cards:
        if o.type != "MESH":
            continue
        me = o.data
        polys = list(me.polygons)
        keys = [tuple(int(round(c * 1e5)) for c in v.co) for v in me.vertices]
        parent = list(range(len(polys)))

        def find(i: int) -> int:
            while parent[i] != i:
                parent[i] = parent[parent[i]]
                i = parent[i]
            return i

        owner: dict[tuple[tuple[int, ...], tuple[int, ...]], int] = {}
        for pi, p in enumerate(polys):
            vs = [keys[v] for v in p.vertices]
            for a, b in zip(vs, vs[1:] + vs[:1], strict=True):
                edge = (a, b) if a <= b else (b, a)
                if edge in owner:
                    ra, rb = find(owner[edge]), find(pi)
                    if ra != rb:
                        parent[rb] = ra
                else:
                    owner[edge] = pi
        groups: dict[int, list[Any]] = {}
        for pi, p in enumerate(polys):
            groups.setdefault(find(pi), []).append(p)
        out += [(o, ps) for ps in groups.values()]
    return out


def make_far_lod(cards: Sequence[Any], max_tris: int = 1500, trunk: Any | None = None, trunk_tris: int = 300, name: str = "far_lod",
                 on_trunk_stall: str = "warn") -> list[Any]:
    """Far LOD from card objects: keep every Nth CARD (grown to match), plus a cut-down trunk.

    ``cards`` is any mix of one-card objects and joined card meshes. A card is a group of connected
    polygons (a curved leaf made of 3 triangles stays whole; see ``_card_groups``). N is the smallest
    stride over cards that keeps card triangles within ``max_tris - trunk_tris`` (all of ``max_tris``
    without a trunk); each kept card is scaled about its center by sqrt(N) so the leaf area on screen
    stays about the same. The new object keeps the cards' UVs and materials (still alpha MASK).
    ``trunk`` (an object) is copied, welded by distance (UV-split shells stall the collapse) and
    collapsed to ``trunk_tris``; the sources are never changed. When the trunk stays over
    ``trunk_tris`` the achieved count is on the trunk object (``far_lod_trunk_tris``) and
    ``on_trunk_stall="warn"`` prints and warns loudly, ``"raise"`` raises RuntimeError.
    Returns the new objects (cards first), already linked to the scene.
    """
    if max_tris <= 0:
        raise ValueError("max_tris must be positive")
    if on_trunk_stall not in ("warn", "raise"):
        raise ValueError("on_trunk_stall must be 'warn' or 'raise'")
    groups = _card_groups(cards)
    if not groups:
        raise ValueError("make_far_lod: no card polygons")
    budget = max_tris - (trunk_tris if trunk is not None else 0)
    tri_counts = [sum(len(p.vertices) - 2 for p in ps) for _, ps in groups]
    total = sum(tri_counts)
    if budget < 2:
        raise ValueError("max_tris leaves no room for cards after the trunk")
    stride = max(1, math.ceil(total / budget))
    grow = math.sqrt(stride)
    bm = bmesh.new()
    try:
        uv_lay = bm.loops.layers.uv.new("UVMap")
        mats: list[Any] = []
        kept = used = 0
        for i, (o, ps) in enumerate(groups):
            if i % stride or used + tri_counts[i] > budget:
                continue
            mw = o.matrix_world
            vids = sorted({v for p in ps for v in p.vertices})
            world = {v: mw @ o.data.vertices[v].co for v in vids}
            ctr = sum(world.values(), Vector()) / len(world)
            verts = {v: bm.verts.new(ctr + (c - ctr) * grow) for v, c in world.items()}
            src_uv = o.data.uv_layers.active
            made = 0
            for p in ps:
                try:
                    f = bm.faces.new([verts[v] for v in p.vertices])
                except ValueError:
                    continue  # degenerate polygon (repeated vertices) or duplicate face
                if src_uv:
                    for lp, li in zip(f.loops, p.loop_indices, strict=True):
                        lp[uv_lay].uv = src_uv.data[li].uv
                mat = o.data.materials[p.material_index] if p.material_index < len(o.data.materials) else None
                if mat not in mats:
                    mats.append(mat)
                f.material_index = mats.index(mat)
                made += 1
            if made:
                kept += 1
                used += tri_counts[i]
            else:
                bmesh.ops.delete(bm, geom=[v for v in verts.values() if v.is_valid and not v.link_faces], context="VERTS")
        if kept == 0:
            raise ValueError("make_far_lod: no card survived (all degenerate or over the triangle cap)")
        me = bpy.data.meshes.new(name)
        bm.normal_update()
        bm.to_mesh(me)
    finally:
        bm.free()
    for m in mats:
        me.materials.append(m)
    far = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(far)
    far["far_lod_stride"], far["far_lod_cards_kept"] = stride, kept
    out = [far]
    if trunk is not None:
        t = trunk.copy()
        t.data = trunk.data.copy()
        t.name = f"{name}_trunk"
        bpy.context.scene.collection.objects.link(t)
        kitbash.weld_by_distance(t)  # seam-split shells cannot collapse across their borders (the old silent stall)
        for _ in range(5):  # collapse is approximate: re-aim until under the cap
            t.data.calc_loop_triangles()
            cur = len(t.data.loop_triangles)
            if cur <= trunk_tris:
                break
            bpy.context.view_layer.objects.active = t
            m = t.modifiers.new("far", "DECIMATE")
            m.decimate_type, m.ratio, m.use_collapse_triangulate = "COLLAPSE", max(trunk_tris * 0.97 / cur, 0.002), True
            with bpy.context.temp_override(object=t, active_object=t):
                bpy.ops.object.modifier_apply(modifier=m.name)
        t.data.calc_loop_triangles()
        got = len(t.data.loop_triangles)
        t["far_lod_trunk_tris"] = got
        if got > trunk_tris:
            msg = f"make_far_lod: trunk decimation stalled at {got} tris (asked for {trunk_tris}); re-run optimize_to_budget on the trunk"
            if on_trunk_stall == "raise":
                raise RuntimeError(msg)
            print(f"[foliage_cards] WARNING {msg}", flush=True)
            warnings.warn(msg, RuntimeWarning, stacklevel=2)
        out.append(t)
    return out
