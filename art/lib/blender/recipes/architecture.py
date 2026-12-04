"""Recipe: a small building from a footprint (floors, window grid, trim, roof).

Pure bmesh, deterministic and fast (no Boolean): each wall bay on each floor is
four wall quads around a recessed window (reveal + glass quad); thin trim bands
mark each floor line; the roof is a flat slab or, for 4-point footprints in the
townhouse style, a gable. Style presets set floor height, bay width and window
size. Material slots: 0 wall, 1 glass, 2 trim/roof. Face winding is fixed per
quad by a desired normal, never by recalculating a non-closed mesh.
Geometry Nodes would express the same grid with Instance on Points; this is the
scripted, test-verified equivalent and bakes the same.
"""

from __future__ import annotations

import bmesh
import bpy
from mathutils import Vector

# style -> (floor_h, bay_w, win_w, win_h, sill, roof, reveal)
STYLES: dict[str, tuple[float, float, float, float, float, str, float]] = {
    "townhouse": (3.0, 3.0, 1.1, 1.6, 0.9, "gable", 0.15),
    "office": (3.6, 2.4, 1.9, 2.2, 0.8, "flat", 0.12),
    "shop": (3.4, 4.0, 3.0, 2.2, 0.5, "flat", 0.2),
}


def _face(bm: bmesh.types.BMesh, pts: list[Vector], want: Vector, mat: int) -> None:
    """Add a polygon whose normal points along `want` (flip the winding if needed)."""
    n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
    if n.dot(want) < 0:
        pts = pts[::-1]
    bm.faces.new([bm.verts.new(p) for p in pts]).material_index = mat


def build_building(footprint: list[tuple[float, float]], floors: int = 3, style: str = "townhouse", name: str = "building") -> bpy.types.Object:
    """Counter-clockwise footprint (>=3 points, meters), `floors` >= 1.

    Raises ValueError on bad input. Returns one mesh object with 3 empty material slots."""
    if style not in STYLES:
        raise ValueError(f"style must be one of {sorted(STYLES)}")
    if len(footprint) < 3 or floors < 1:
        raise ValueError("need a footprint of 3+ points and at least 1 floor")
    fh, bay_w, ww, wh, sill, roof, rev = STYLES[style]
    up = Vector((0, 0, 1))
    n = len(footprint)
    top = floors * fh
    bm = bmesh.new()
    centroid = Vector((sum(p[0] for p in footprint) / n, sum(p[1] for p in footprint) / n, 0.0))
    for i in range(n):
        p0 = Vector((*footprint[i], 0.0))
        p1 = Vector((*footprint[(i + 1) % n], 0.0))
        edge = p1 - p0
        if edge.length < 0.5:
            continue
        along = edge.normalized()
        out = Vector((along.y, -along.x, 0.0))  # CCW footprint: outside is on the right
        bays = max(1, round(edge.length / bay_w))
        bw = edge.length / bays
        ww_ = min(ww, bw * 0.8)

        def rect(base: Vector, u0: float, v0: float, u1: float, v1: float, mat: int = 0, push: float = 0.0, want: Vector = out) -> None:
            def pt(u: float, v: float) -> Vector:
                return base + along * u + up * v + out * push
            _face(bm, [pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)], want, mat)

        for f in range(floors):
            for b in range(bays):
                base = p0 + along * (b * bw) + up * (f * fh)
                cx = (bw - ww_) / 2
                v_top = sill + wh
                rect(base, 0, 0, bw, sill)
                rect(base, 0, v_top, bw, fh)
                rect(base, 0, sill, cx, v_top)
                rect(base, cx + ww_, sill, bw, v_top)
                # reveal: four sides stepping back by `rev`, then the glass
                for (ua, va), (ub, vb), want in (
                    ((cx, sill), (cx, v_top), along),
                    ((cx + ww_, sill), (cx + ww_, v_top), -along),
                    ((cx, v_top), (cx + ww_, v_top), -up),
                    ((cx, sill), (cx + ww_, sill), up),
                ):
                    a0, b0 = base + along * ua + up * va, base + along * ub + up * vb
                    _face(bm, [a0, b0, b0 - out * rev, a0 - out * rev], want, 2)
                rect(base, cx, sill, cx + ww_, v_top, 1, -rev)
            # floor-line trim band: front, top and bottom faces of a 12 cm strip
            z = (f + 1) * fh - 0.12
            t0, t1 = p0 + up * z, p1 + up * z
            o6 = out * 0.06
            _face(bm, [t0 + o6, t1 + o6, t1 + o6 + up * 0.12, t0 + o6 + up * 0.12], out, 2)
            _face(bm, [t0, t1, t1 + o6, t0 + o6], -up, 2)
            _face(bm, [t0 + up * 0.12, t1 + up * 0.12, t1 + up * 0.12 + o6, t0 + up * 0.12 + o6], up, 2)
    ring = [Vector((x, y, top)) for x, y in footprint]
    if roof == "gable" and n == 4:
        ra = (ring[0] + ring[1]) / 2 + up * 1.6
        rb = (ring[2] + ring[3]) / 2 + up * 1.6
        for poly in ([ring[0], ring[1], ra], [ring[1], ring[2], rb, ra], [ring[2], ring[3], rb], [ring[3], ring[0], ra, rb]):
            mid = sum(poly, Vector()) / len(poly)
            _face(bm, poly, (mid - centroid) + up * 0.5, 2)
    else:
        _face(bm, ring, up, 2)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for _ in range(3):
        me.materials.append(None)
    for p in me.polygons:
        p.use_smooth = False
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o
