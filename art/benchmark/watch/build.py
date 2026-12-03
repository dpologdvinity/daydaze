"""Generic analog wristwatch (steel case, knurled bezel, domed crystal, navy dial, leather strap).

Benchmark task 9 (docs/agents/blender-benchmark.md). No logos, no text, generic shapes.
Dimensions in mm while modelling (case 40 diameter, 11 thick, lug-to-lug 47, strap 19.6),
scaled to meters at object creation. Face is +Z, 12 o'clock is +Y, crown is +X.

`build(detail)` returns the parts. detail="high" has stitching, minute track, strap holes and
knurls as real geometry (the bake source); detail="low" keeps the silhouette plus a few cheap
details and gets those baked into one atlas material (ship step).

References (never committed; downloaded to /tmp/benchmark/watch/refs):
  Seiko 5 SSK003 photo, Wikimedia Commons, CC BY-SA 4.0 (dial color, steel finish, case proportion);
  Binkada quartz wristwatch photos, Wikimedia Commons, CC BY-SA 4.0 (dial gloss).
Shape and proportions are generic; nothing is copied from those watches.
"""

from __future__ import annotations

import math
import sys
from dataclasses import dataclass, field

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parents[2] / "lib"))  # for blender.recipes

MM = 0.001
Pt2 = tuple[float, float]

# --- design numbers (mm) ---
CASE_R = 20.0
LUG_Y = 23.5  # half of lug-to-lug 47
STRAP_W = 19.6
LOOP_A, LOOP_B = 27.0, 26.0  # strap loop ellipse half axes
LUG_ATTACH = (21.5, 3.2)  # (y, z) where the strap meets the lug bar
POSE = (305.0, 60.0, 210.0)  # hour, minute, second hand angles (10:10:35), degrees clockwise from 12


@dataclass
class Parts:
    """Objects of one build. `body` are the opaque parts, `glass` the crystal."""

    body: list[bpy.types.Object] = field(default_factory=list)
    glass: bpy.types.Object | None = None


# ---------------------------------------------------------------- materials
def _mat(name: str, color: tuple[float, float, float], rough: float, metal: float = 0.0, **extra: float) -> bpy.types.Material:
    """Principled material from linear color; `extra` keys are Principled input names."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1.0)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    for k, v in extra.items():
        b.inputs[k.replace("_", " ")].default_value = v
    return m


def make_materials() -> dict[str, bpy.types.Material]:
    """All watch materials. Steel is 18/8-ish: F0 ~0.78 neutral, roughness 0.2 (satin sides, polished by shape)."""
    from importlib import import_module

    leather = import_module("blender.recipes.leather").make_leather_material(seed=4, color="4a2a16", grain_scale=900.0, folds=0.25)
    return {
        "steel": _mat("steel", (0.62, 0.63, 0.65), 0.2, 1.0),
        "hand": _mat("hand", (0.72, 0.72, 0.74), 0.14, 1.0),
        "dial": _mat("dial", (0.006, 0.02, 0.075), 0.5, 0.15, Coat_Weight=0.15, Coat_Roughness=0.15),
        "print": _mat("print", (0.8, 0.8, 0.78), 0.5, 0.0),
        "leather": leather,
        "thread": _mat("thread", (0.62, 0.52, 0.36), 0.7, 0.0),
        "hole": _mat("hole", (0.01, 0.006, 0.004), 0.8, 0.0),
        "glass": _mat("glass", (1.0, 1.0, 1.0), 0.0, 0.0, Transmission_Weight=1.0, IOR=1.52),
    }


# ---------------------------------------------------------------- mesh helpers
def _finish(bm: bmesh.types.BMesh, name: str, mat: bpy.types.Material, sharp_deg: float = 35.0, loc: Vector | None = None) -> bpy.types.Object:
    """bmesh (mm) -> object (m): welded, outward normals, smooth with sharp edges past `sharp_deg`."""
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0.0) > math.radians(sharp_deg))
    for f in bm.faces:
        f.smooth = True
    bmesh.ops.scale(bm, vec=(MM, MM, MM), verts=bm.verts[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if loc is not None:
        ob.location = loc * MM
    return ob


def revolve(profile: list[Pt2], segs: int, radial=None) -> bmesh.types.BMesh:
    """Spin an (r, z) profile around Z. `radial(i, r)` may return a modified radius per segment (knurl)."""
    bm = bmesh.new()
    rings = []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        ring = []
        for r, z in profile:
            rr = radial(i, r) if radial else r
            ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), z)))
        rings.append(ring)
    for i in range(segs):
        a_, b_ = rings[i], rings[(i + 1) % segs]
        for j in range(len(profile) - 1):
            try:
                bm.faces.new((a_[j], a_[j + 1], b_[j + 1], b_[j]))
            except ValueError:
                pass
    return bm


def prism(poly: list[Pt2], z0: float, z1: float, bm: bmesh.types.BMesh | None = None, xf: Matrix | None = None) -> bmesh.types.BMesh:
    """Extrude a convex 2D polygon (x, y) between z0 and z1, optionally transformed by `xf`."""
    bm = bm or bmesh.new()
    xf = xf or Matrix.Identity(4)
    lo = [bm.verts.new(xf @ Vector((x, y, z0))) for x, y in poly]
    hi = [bm.verts.new(xf @ Vector((x, y, z1))) for x, y in poly]
    n = len(poly)
    bm.faces.new(lo[::-1])
    bm.faces.new(hi)
    for i in range(n):
        bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
    return bm


def box(bm: bmesh.types.BMesh, center: Vector, size: tuple[float, float, float], rot_z: float = 0.0) -> None:
    """Axis box rotated about Z (degrees, counter-clockwise), appended to `bm`."""
    sx, sy, sz = size
    xf = Matrix.Translation(center) @ Matrix.Rotation(math.radians(rot_z), 4, "Z")
    prism([(-sx / 2, -sy / 2), (sx / 2, -sy / 2), (sx / 2, sy / 2), (-sx / 2, sy / 2)], -sz / 2, sz / 2, bm, xf)


def frame(c: Vector, x: Vector, y: Vector, z: Vector) -> Matrix:
    """Transform whose columns are the basis x, y, z and origin c (all as 3-vectors)."""
    m = Matrix((x.to_3d(), y.to_3d(), z.to_3d())).transposed().to_4x4()
    m.translation = c
    return m


def radial_pos(angle_deg: float, r: float) -> Vector:
    """Point at `r` mm from the dial center, `angle_deg` clockwise from 12 o'clock."""
    a = math.radians(angle_deg)
    return Vector((r * math.sin(a), r * math.cos(a), 0.0))


# ---------------------------------------------------------------- parts
def case_parts(m: dict[str, bpy.types.Material], hi: bool) -> list[bpy.types.Object]:
    """Case mid, caseback, lugs, bezel (knurled), crown."""
    seg = 96 if hi else 40
    out: list[bpy.types.Object] = []
    mid = [(0, 0), (14.5, 0), (16.2, 0.35), (17.4, 1.2), (19.2, 2.3), (20.0, 3.5), (20.0, 6.0), (17.6, 6.0), (17.6, 5.2), (0, 5.2)]
    out.append(_finish(revolve(mid, seg), "case", m["steel"], 40))
    bez = [(17.0, 6.0), (20.3, 6.0), (20.5, 6.5), (20.5, 8.3), (19.7, 9.05), (17.9, 9.1), (17.0, 8.6)]
    out.append(_finish(revolve(bez, 120 if hi else 60, lambda i, r: r + (0.22 if r > 20 and i % 2 == 0 else 0.0)), "bezel", m["steel"], 50))
    bm = bmesh.new()
    lug = [(15.0, 6.2), (19.5, 6.0), (22.4, 5.0), (LUG_Y, 3.7), (23.2, 2.4), (21.0, 1.6), (17.5, 1.0), (15.0, 1.0)]
    for sy in (1, -1):
        for sx in (1, -1):
            # polygon is in (y, z); build as (x=y, y=z) prism along world X then remap
            x0, x1 = (STRAP_W / 2 + 0.2, STRAP_W / 2 + 3.6)
            lo, hi_ = (x0, x1) if sx > 0 else (-x1, -x0)
            _lug(bm, lug, lo, hi_, sy)
    out.append(_finish(bm, "lugs", m["steel"], 35))
    cs = 24 if hi else 12
    crown = [(0, 0), (1.5, 0), (2.0, 0.5), (2.1, 3.0), (1.7, 3.6), (0, 3.6)]
    bm2 = revolve(crown, cs, lambda i, r: r - (0.16 if (i % 2) and r > 1.9 else 0.0))
    bmesh.ops.rotate(bm2, verts=bm2.verts[:], cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, "Y"))
    bmesh.ops.translate(bm2, verts=bm2.verts[:], vec=(CASE_R - 0.4, 0, 3.8))
    out.append(_finish(bm2, "crown", m["steel"], 40))
    return out


def _lug(bm: bmesh.types.BMesh, poly_yz: list[Pt2], x0: float, x1: float, sy: int) -> None:
    """One lug: polygon given in (y, z), extruded in X from x0 to x1, mirrored to -Y by `sy`."""
    pts = [(sy * y, z) for y, z in poly_yz]
    lo = [bm.verts.new((x0, y, z)) for y, z in pts]
    hi = [bm.verts.new((x1, y, z)) for y, z in pts]
    n = len(pts)
    bm.faces.new(lo[::-1])
    bm.faces.new(hi)
    for i in range(n):
        bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))


def crystal(m: dict[str, bpy.types.Material], hi: bool) -> bpy.types.Object:
    """Domed sapphire crystal: flat underside at z=8, apex z=10.9."""
    prof = [(0, 10.9), (6, 10.75), (11, 10.25), (14.5, 9.5), (16.4, 8.9), (17.3, 8.5), (17.3, 8.0), (0, 8.0)]
    return _finish(revolve(prof, 72 if hi else 40), "crystal", m["glass"], 60)


def dial_parts(m: dict[str, bpy.types.Material], hi: bool) -> list[bpy.types.Object]:
    """Dial disc, 12 applied indices, minute track (high only), hands, center cap."""
    out: list[bpy.types.Object] = []
    out.append(_finish(revolve([(0, 6.4), (16.9, 6.4), (16.9, 5.8), (0, 5.8)], 72 if hi else 40), "dial", m["dial"], 40))
    bm = bmesh.new()
    for k in range(12):
        long_ = k % 3 == 0
        ln = 5.6 if long_ else 4.2
        c = radial_pos(k * 30, 14.3 - (0.0 if long_ else -0.7))
        c.z = 6.75
        box(bm, c, (1.5 if long_ else 1.2, ln, 0.7), -k * 30)
    out.append(_finish(bm, "indices", m["hand"], 20))
    if hi:
        bm = bmesh.new()
        for k in range(60):
            five = k % 5 == 0
            c = radial_pos(k * 6, 16.0)
            c.z = 6.43
            box(bm, c, (0.6 if five else 0.32, 1.7 if five else 1.2, 0.08), -k * 6)
        out.append(_finish(bm, "track", m["print"], 20))
    for name, ang, ln, wd, z0 in (("hour", POSE[0], 9.6, 1.35, 7.0), ("minute", POSE[1], 15.0, 0.95, 7.3)):
        pts = [(0, -2.6), (-wd * .8, -0.8), (-wd, 2.5), (0, ln), (wd, 2.5), (wd * .8, -0.8)]
        xf = Matrix.Rotation(math.radians(-ang), 4, "Z")
        out.append(_finish(prism(pts, z0, z0 + 0.28, None, xf), name, m["hand"], 25))
    xf = Matrix.Rotation(math.radians(-POSE[2]), 4, "Z")
    sec = prism([(-0.22, -6.5), (-0.22, 16.3), (0.22, 16.3), (0.22, -6.5)], 7.6, 7.8, None, xf)
    bmesh.ops.create_cone(sec, cap_ends=True, segments=10 if hi else 6, radius1=0.9, radius2=0.9, depth=0.2,
                          matrix=xf @ Matrix.Translation((0, -4.6, 7.7)))
    bmesh.ops.create_cone(sec, cap_ends=True, segments=16 if hi else 8, radius1=1.15, radius2=1.15, depth=0.9,
                          matrix=Matrix.Translation((0, 0, 7.85)))
    out.append(_finish(sec, "second", m["hand"], 25))
    return out


# ---------------------------------------------------------------- strap
def _loop_point(phi_deg: float, inset: float = 0.0) -> Vector:
    """Point (0, y, z) on the strap-loop ellipse, `phi` from +Y axis counter-clockwise in the YZ plane."""
    zc = LUG_ATTACH[1] - LOOP_B * math.sqrt(1 - (LUG_ATTACH[0] / LOOP_A) ** 2)
    a, b = LOOP_A - inset, LOOP_B - inset
    p = math.radians(phi_deg)
    return Vector((0.0, a * math.cos(p), zc + b * math.sin(p)))


def strap_path(side: int, hi: bool) -> list[tuple[Vector, Vector, float]]:
    """Stations (position of inner surface, outward normal, inset used) for strap `side` (+1 buckle side, -1 tail side)."""
    phi0 = math.degrees(math.acos(LUG_ATTACH[0] / LOOP_A))
    n = 70 if hi else 18
    pts = []
    if side > 0:
        a0, a1 = phi0, -76.0
        phis = [a0 + (a1 - a0) * i / n for i in range(n + 1)]
        insets = [0.0] * len(phis)
    else:
        a0, a1 = 180.0 - phi0, 180.0 + 124.0  # tail passes the buckle (-56 deg == 304)
        phis = [a0 + (a1 - a0) * i / n for i in range(n + 1)]
        insets = [3.0 * min(1.0, max(0.0, (p - 215.0) / 40.0)) ** 1.5 * 1.0 for p in phis]
        # inset the tail only after it passes the bottom so it tucks under the buckle strap
    zc = _loop_point(0).z - 0.0
    for p, ins in zip(phis, insets):
        pos = _loop_point(p, ins)
        eps = 0.5
        t = (_loop_point(p + eps, ins) - _loop_point(p - eps, ins)).normalized()
        nrm = Vector((0, t.z, -t.y))
        if nrm.dot(pos - Vector((0, 0, zc))) < 0:
            nrm = -nrm
        pts.append((pos, nrm, ins))
    return pts


def strap(m: dict[str, bpy.types.Material], side: int, hi: bool) -> list[bpy.types.Object]:
    """Leather strap half: rounded-rectangle section swept along the loop. `side` +1 buckle half, -1 tail half."""
    st = strap_path(side, hi)
    n = len(st)
    bm = bmesh.new()
    rings = []
    for i, (pos, nrm, _) in enumerate(st):
        u = i / (n - 1)
        w = STRAP_W / 2 * (1.0 - 0.1 * u)
        t = 3.4 - 1.0 * u
        c = 0.7
        sec = [(-w + c, 0), (w - c, 0), (w, c), (w, t - c), (w - c, t), (-w + c, t), (-w, t - c), (-w, c)]
        ring = [bm.verts.new(pos + Vector((x, 0, 0)) + nrm * v) for x, v in sec]
        rings.append(ring)
    for i in range(n - 1):
        for j in range(8):
            bm.faces.new((rings[i][j], rings[i][(j + 1) % 8], rings[i + 1][(j + 1) % 8], rings[i + 1][j]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    name = "strap_a" if side > 0 else "strap_b"
    objs = [_finish(bm, name, m["leather"], 55)]
    if hi:
        sb, hb = bmesh.new(), bmesh.new()
        step = 4.0
        # stitch dashes along both edges every 4 mm of arc length
        acc = 0.0
        for i in range(n - 1):
            p0, n0, _ = st[i]
            p1, _, _ = st[i + 1]
            seg = (p1 - p0).length
            acc += seg
            if acc >= step:
                acc = 0.0
                u = i / (n - 1)
                w = STRAP_W / 2 * (1.0 - 0.1 * u)
                t = 3.4 - 1.0 * u
                tang = (p1 - p0).normalized()
                for sx in (-1, 1):
                    ctr = p0 + Vector((sx * (w - 2.0), 0, 0)) + n0 * (t + 0.02)
                    xf = frame(ctr, tang.cross(n0), tang, n0)
                    prism([(-0.25, -1.3), (0.25, -1.3), (0.25, 1.3), (-0.25, 1.3)], 0, 0.22, sb, xf)
        if side < 0:
            # five buckle holes along the tail, as dark discs on the outer face
            for q in range(5):
                idx = int((n - 1) * (0.62 + 0.06 * q))
                pos, nrm, _ = st[idx]
                tang = Vector((0, -nrm.z, nrm.y))
                xf = frame(pos + nrm * 2.4, tang.cross(nrm), tang, nrm)
                bmesh.ops.create_cone(hb, cap_ends=True, segments=14, radius1=0.9, radius2=0.9, depth=0.1, matrix=xf)
        else:
            hb.free()
            hb = None
        objs.append(_finish(sb, name + "_stitch", m["thread"], 40))
        if hb is not None:
            objs.append(_finish(hb, name + "_holes", m["hole"], 40))
    return objs


def buckle(m: dict[str, bpy.types.Material], hi: bool) -> bpy.types.Object:
    """Pin buckle at the end of the buckle half: frame (4 bars) plus tongue, steel."""
    pos, nrm, _ = strap_path(1, hi)[-1]
    tang = Vector((0, -nrm.z, nrm.y))
    if tang.dot(_loop_point(-76.0) - _loop_point(-70.0)) < 0:
        tang = -tang
    xax = Vector((1, 0, 0))
    bm = bmesh.new()
    base = pos + nrm * 1.2

    def bar(c: Vector, along: Vector, ln: float, sec: float) -> None:
        z = nrm
        y = along.normalized()
        x = y.cross(z).normalized()
        xf = frame(c, x, y, z)
        prism([(-sec / 2, -ln / 2), (sec / 2, -ln / 2), (sec / 2, ln / 2), (-sec / 2, ln / 2)], -sec / 2, sec / 2, bm, xf)

    half = STRAP_W / 2 * 0.9 + 1.3
    bar(base - tang * 0.4, xax, 2 * half, 1.5)
    bar(base + tang * 7.4, xax, 2 * half, 1.5)
    bar(base + tang * 3.5 + xax * half, tang, 8.2, 1.5)
    bar(base + tang * 3.5 - xax * half, tang, 8.2, 1.5)
    bar(base + tang * 3.0, tang, 8.4, 0.9)
    return _finish(bm, "buckle", m["steel"], 40)


def keeper(m: dict[str, bpy.types.Material]) -> bpy.types.Object:
    """Leather keeper loop wrapped around the strap stack near the buckle."""
    st = strap_path(1, False)
    pos, nrm, _ = st[-4]
    nxt = st[-3][0]
    tang = (nxt - pos).normalized()
    y, z = tang, nrm
    x = y.cross(z).normalized()
    bm = bmesh.new()
    xf = frame(pos + nrm * 0.1 - z * 3.8, x, y, z)
    w = STRAP_W / 2 * 0.9 + 0.8
    # a rectangular tube around the stack: walls built from four thin prisms in the (x, z) plane
    for (cx, cz, sx, sz) in ((0, 8.4, 2 * w, 0.8), (0, 0.4, 2 * w, 0.8), (-w + 0.4, 4.4, 0.8, 8.8), (w - 0.4, 4.4, 0.8, 8.8)):
        prism([(-sx / 2, -1.1), (sx / 2, -1.1), (sx / 2, 1.1), (-sx / 2, 1.1)], -sz / 2, sz / 2, bm, xf @ Matrix.Translation((cx, 0, cz)))
    return _finish(bm, "keeper", m["leather"], 40)


# ---------------------------------------------------------------- top level
def build(detail: str = "high") -> Parts:
    """Create the whole watch in the current scene. detail is 'high' or 'low'."""
    hi = detail == "high"
    m = make_materials()
    p = Parts()
    p.body += case_parts(m, hi)
    p.body += dial_parts(m, hi)
    p.body += strap(m, 1, hi) + strap(m, -1, hi)
    p.body += [buckle(m, hi), keeper(m)]
    p.glass = crystal(m, hi)
    return p


def build_for_ref() -> None:
    """Hook for ref_check.py: high-detail watch in the factory scene."""
    build("high")


def tri_count(objs: list[bpy.types.Object]) -> int:
    """Triangle count of `objs` (evaluated, n-gons split)."""
    n = 0
    for o in objs:
        n += sum(len(p.vertices) - 2 for p in o.data.polygons)
    return n
