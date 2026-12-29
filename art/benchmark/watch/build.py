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
import random
import sys
from dataclasses import dataclass, field

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parents[2] / "lib"))  # for blender.recipes

# Modeling happens in millimeters; this scales to meters at object creation.
MM = 0.001
# A 2D point (x, y) or profile point (r, z) in mm.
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


def _sunburst_dial() -> bpy.types.Material:
    """Navy dial with a radial sunburst: noise streaks along the angle, driving value, roughness and a faint coat.

    Everything stays on Principled inputs so it bakes (Base Color, Roughness).
    """
    m = _mat("dial", (0.006, 0.02, 0.075), 0.4, 0.2, Coat_Weight=0.2, Coat_Roughness=0.2)
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])
    ang = nt.nodes.new("ShaderNodeMath")
    ang.operation = "ARCTAN2"
    nt.links.new(sep.outputs["Y"], ang.inputs[0])
    nt.links.new(sep.outputs["X"], ang.inputs[1])
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = 55.0  # streak count around the dial
    nt.links.new(ang.outputs[0], mul.inputs[0])
    nt.links.new(mul.outputs[0], comb.inputs["X"])
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 1.0
    nz.inputs["Detail"].default_value = 3.0
    nt.links.new(comb.outputs[0], nz.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.3, 0.7
    ramp.color_ramp.elements[0].color = (0.012, 0.035, 0.12, 1)
    ramp.color_ramp.elements[1].color = (0.03, 0.085, 0.26, 1)
    nt.links.new(nz.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    r2 = nt.nodes.new("ShaderNodeMapRange")
    r2.inputs["To Min"].default_value, r2.inputs["To Max"].default_value = 0.28, 0.5
    nt.links.new(nz.outputs["Fac"], r2.inputs["Value"])
    nt.links.new(r2.outputs["Result"], b.inputs["Roughness"])
    return m


def _edge_mat() -> bpy.types.Material:
    """Painted strap edge: darker, glossier than the grain, with noisy wear showing lighter leather."""
    m = _mat("edge", (0.05, 0.028, 0.014), 0.3, 0.0)
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 260.0
    nz.inputs["Detail"].default_value = 6.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.55, 0.72
    ramp.color_ramp.elements[0].color = (0.045, 0.024, 0.012, 1)
    ramp.color_ramp.elements[1].color = (0.16, 0.085, 0.04, 1)  # worn through to leather
    nt.links.new(nz.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    rr = nt.nodes.new("ShaderNodeMapRange")
    rr.inputs["To Min"].default_value, rr.inputs["To Max"].default_value = 0.28, 0.6
    nt.links.new(nz.outputs["Fac"], rr.inputs["Value"])
    nt.links.new(rr.outputs["Result"], b.inputs["Roughness"])
    return m


def make_materials() -> dict[str, bpy.types.Material]:
    """All watch materials. Case sides use the brushed-metal recipe (scale-aware), bezel/hands are polished steel."""
    from importlib import import_module

    rec = import_module("blender.recipes")  # noqa: F841  (package import keeps sys.path honest)
    leather = import_module("blender.recipes.leather").make_leather_material(seed=4, color="4a2a16", grain_scale=380.0, folds=0.25, scale_m=0.02)
    brushed = import_module("blender.recipes.metal").make_metal_material(seed=2, kind="brushed", base="steel", scale_m=0.04)
    glass = _mat("glass", (0.9, 0.97, 0.95), 0.0, 0.0, Transmission_Weight=1.0, IOR=1.52, Specular_IOR_Level=0.35)
    return {
        "steel": brushed,
        "polished": _mat("polished", (0.66, 0.67, 0.69), 0.1, 1.0),
        "hand": _mat("hand", (0.72, 0.72, 0.74), 0.12, 1.0),
        "dial": _sunburst_dial(),
        "print": _mat("print", (0.8, 0.8, 0.78), 0.5, 0.0),
        "lume": _mat("lume", (0.62, 0.8, 0.66), 0.6, 0.0, Emission_Color=(0.45, 0.9, 0.6, 1.0), Emission_Strength=0.6),
        "leather": leather,
        "thread": _mat("thread", (0.62, 0.52, 0.36), 0.7, 0.0),
        "hole": _mat("hole", (0.01, 0.006, 0.004), 0.8, 0.0),
        "edge": _edge_mat(),
        "glass": glass,
    }


# ---------------------------------------------------------------- mesh helpers
def _finish(bm: bmesh.types.BMesh, name: str, mat: bpy.types.Material, sharp_deg: float = 35.0, loc: Vector | None = None,
            extra: tuple[bpy.types.Material, ...] = ()) -> bpy.types.Object:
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
    for em in extra:
        me.materials.append(em)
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


def bevel_all(bm: bmesh.types.BMesh, offset: float, segments: int = 2) -> None:
    """Bevel every edge of `bm` (mm); gives machined parts their chamfer highlight."""
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=offset, segments=segments, affect="EDGES")


def tube(bm: bmesh.types.BMesh, p0: Vector, p1: Vector, r: float, seg: int = 10, r1: float | None = None) -> None:
    """Capped cylinder (optionally tapered) from p0 to p1."""
    d = p1 - p0
    z = d.normalized()
    x = z.cross(Vector((0, 0, 1)) if abs(z.z) < 0.9 else Vector((1, 0, 0))).normalized()
    y = z.cross(x)
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r1 is None else r1, depth=d.length,
                          matrix=frame((p0 + p1) / 2, x, y, z))


def ball(bm: bmesh.types.BMesh, c: Vector, r: float) -> None:
    """UV sphere of radius r at c."""
    bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=r, matrix=Matrix.Translation(c))


def radial_pos(angle_deg: float, r: float) -> Vector:
    """Point at `r` mm from the dial center, `angle_deg` clockwise from 12 o'clock."""
    a = math.radians(angle_deg)
    return Vector((r * math.sin(a), r * math.cos(a), 0.0))


# ---------------------------------------------------------------- parts
def case_parts(m: dict[str, bpy.types.Material], hi: bool) -> list[bpy.types.Object]:
    """Case mid, caseback, lugs, bezel (knurled), crown."""
    seg = 128 if hi else 96
    out: list[bpy.types.Object] = []
    mid = [(0, 0), (14.5, 0), (16.2, 0.35), (17.4, 1.2), (19.2, 2.3), (20.0, 3.5), (20.0, 6.0), (17.6, 6.0), (17.6, 5.2), (0, 5.2)]
    out.append(_finish(revolve(mid, seg), "case", m["steel"], 40))
    bez = [(17.0, 6.0), (20.2, 6.0), (20.5, 6.3), (20.62, 6.8), (20.62, 8.0), (20.3, 8.6), (19.5, 9.0), (18.2, 9.1), (17.5, 9.0), (17.1, 8.6), (17.0, 8.2)]
    out.append(_finish(revolve(bez, 120 if hi else 96, (lambda i, r: r + (0.22 if r > 20 and i % 2 == 0 else 0.0)) if hi else None), "bezel", m["polished"], 50))
    bm = bmesh.new()
    lug = [(15.0, 6.2), (19.5, 6.0), (22.4, 5.0), (LUG_Y, 3.7), (23.2, 2.4), (21.0, 1.6), (17.5, 1.0), (15.0, 1.0)]
    for sy in (1, -1):
        for sx in (1, -1):
            # polygon is in (y, z); build as (x=y, y=z) prism along world X then remap
            x0, x1 = (STRAP_W / 2 + 0.2, STRAP_W / 2 + 3.6)
            lo, hi_ = (x0, x1) if sx > 0 else (-x1, -x0)
            _lug(bm, lug, lo, hi_, sy)
    bevel_all(bm, 0.3, 2 if hi else 1)  # polished chamfer catches the highlight
    out.append(_finish(bm, "lugs", m["steel"], 35))
    pb = bmesh.new()
    for sy in (1, -1):  # spring bars: visible pin ends just proud of the lug sides
        tube(pb, Vector((-STRAP_W / 2 - 3.7, sy * LUG_ATTACH[0], LUG_ATTACH[1])), Vector((STRAP_W / 2 + 3.7, sy * LUG_ATTACH[0], LUG_ATTACH[1])), 0.7, 10 if hi else 6)
    out.append(_finish(pb, "springbars", m["polished"], 40))
    cs = 32 if hi else 24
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
    return _finish(revolve(prof, 128 if hi else 72), "crystal", m["glass"], 60)


def dial_parts(m: dict[str, bpy.types.Material], hi: bool) -> list[bpy.types.Object]:
    """Dial disc, 12 applied indices, minute track (high only), hands, center cap."""
    out: list[bpy.types.Object] = []
    out.append(_finish(revolve([(0, 6.4), (16.9, 6.4), (16.9, 5.8), (0, 5.8)], 96 if hi else 72), "dial", m["dial"], 40))
    bm = bmesh.new()
    lm = bmesh.new()
    for k in range(12):
        long_ = k % 3 == 0
        ln = 5.6 if long_ else 4.2
        wd = 1.5 if long_ else 1.2
        c = radial_pos(k * 30, 14.3 - (0.0 if long_ else -0.7))
        c.z = 6.75
        box(bm, c, (wd, ln, 0.7), -k * 30)
        cl = Vector(c)
        cl.z = 7.1
        box(lm, cl, (wd - 0.5, ln - 0.8, 0.08), -k * 30)
    bevel_all(bm, 0.12, 1)
    out.append(_finish(bm, "indices", m["hand"], 30))
    out.append(_finish(lm, "lume", m["lume"], 30))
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
        hb = prism(pts, z0, z0 + 0.3, None, xf)
        bevel_all(hb, 0.07, 1)
        out.append(_finish(hb, name, m["hand"], 25))
        inlay = [(0, -0.6), (-wd * .42, 0.3), (-wd * .52, 2.6), (0, ln - 1.9), (wd * .52, 2.6), (wd * .42, 0.3)]
        out.append(_finish(prism(inlay, z0 + 0.28, z0 + 0.34, None, xf), name + "_lume", m["lume"], 25))
    xf = Matrix.Rotation(math.radians(-POSE[2]), 4, "Z")
    sec = prism([(-0.16, -6.5), (-0.16, 15.8), (0, 16.6), (0.16, 15.8), (0.16, -6.5)], 7.6, 7.78, None, xf)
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
    n = 70 if hi else 36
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
            f = bm.faces.new((rings[i][j], rings[i][(j + 1) % 8], rings[i + 1][(j + 1) % 8], rings[i + 1][j]))
            f.material_index = 1 if j in (1, 2, 3, 5, 6, 7) else 0  # edge paint on sides and chamfers
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    name = "strap_a" if side > 0 else "strap_b"
    objs = [_finish(bm, name, m["leather"], 55, extra=(m["edge"],))]
    if hi:
        sb, hb = bmesh.new(), bmesh.new()
        step = 4.0
        # stitch dashes along both edges every 4 mm of arc length
        acc = 0.0
        rng = random.Random(7 + side)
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
                    jx, jl, jr = rng.uniform(-0.12, 0.12), rng.uniform(-0.25, 0.25), rng.uniform(-0.05, 0.05)
                    ctr = p0 + Vector((sx * (w - 2.0) + jx, 0, 0)) + n0 * (t + 0.02)
                    ax = (tang + tang.cross(n0) * jr).normalized()
                    xf = frame(ctr, ax.cross(n0), ax, n0)
                    ln = 1.3 + jl
                    prism([(-0.25, -ln), (0.25, -ln), (0.25, ln), (-0.25, ln)], 0, 0.22, sb, xf)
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
    """Tang buckle: rounded rectangular tube frame with corner balls, a center bar the strap wraps, and a tapered tang."""
    pos, nrm, _ = strap_path(1, hi)[-1]
    tang = Vector((0, -nrm.z, nrm.y))
    if tang.dot(_loop_point(-76.0) - _loop_point(-70.0)) < 0:
        tang = -tang
    xax = Vector((1, 0, 0))
    bm = bmesh.new()
    base = pos + nrm * 1.3
    half = STRAP_W / 2 * 0.9 + 1.6
    r = 0.85
    sg = 10 if hi else 6
    c00, c10 = base - tang * 0.6 - xax * half, base - tang * 0.6 + xax * half
    c01, c11 = base + tang * 7.6 - xax * half, base + tang * 7.6 + xax * half
    for p, q in ((c00, c10), (c01, c11), (c00, c01), (c10, c11)):
        tube(bm, p, q, r, sg)
    for c in (c00, c10, c01, c11):
        ball(bm, c, r)
    mid = base + tang * 0.6
    tube(bm, mid - xax * (half - 0.4), mid + xax * (half - 0.4), 0.6, sg)  # strap-wrap bar
    tip = base + tang * 6.4 + nrm * 0.5
    tube(bm, base + nrm * 0.45 + tang * 0.2, tip, 0.55, sg, 0.3)  # tang resting on the far bar
    return _finish(bm, "buckle", m["polished"], 40)


def keeper(m: dict[str, bpy.types.Material], hi: bool) -> bpy.types.Object:
    """Leather keeper loop wrapped around the strap stack near the buckle, with rounded edges."""
    st = strap_path(1, False)
    pos, nrm, _ = st[-4]
    nxt = st[-3][0]
    tang = (nxt - pos).normalized()
    y, z = tang, nrm
    x = y.cross(z).normalized()
    bm = bmesh.new()
    xf = frame(pos + nrm * 0.1 - z * 3.8, x, y, z)
    w = STRAP_W / 2 * 0.9 + 0.8
    for (cx, cz, sx, sz) in ((0, 8.4, 2 * w, 0.9), (0, 0.4, 2 * w, 0.9), (-w + 0.45, 4.4, 0.9, 8.8), (w - 0.45, 4.4, 0.9, 8.8)):
        prism([(-sx / 2, -1.1), (sx / 2, -1.1), (sx / 2, 1.1), (-sx / 2, 1.1)], -sz / 2, sz / 2, bm, xf @ Matrix.Translation((cx, 0, cz)))
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
    if hi:
        bevel_all(bm, 0.18, 1)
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
    p.body += [buckle(m, hi), keeper(m, hi)]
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
