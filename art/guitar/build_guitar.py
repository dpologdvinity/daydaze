"""Generic double-cutaway solid-body electric guitar, built from scratch.

A Stratocaster-family instrument with no logos, brand names or trademark
headstock: three-tone sunburst finish, maple neck, rosewood fingerboard, three
single coils, 3-ply pickguard, six-saddle tremolo, 3 knobs, a 5-way blade
switch, jack plate, six tuners, nut and strings. Everything is modeled in
meters, face up (+Z), neck toward +X, bass side +Y, origin at the center of
the neck/body join (fret 17, mid body thickness).

References (proportions and appearance only, nothing copied; the images are
NOT committed). Wikimedia Commons, downloaded to /tmp/guitar-refs/:
  - "Fender Stratocaster body (2008-10-13 14.01.14 by irish10567).jpg"
    CC BY 2.0: front view; body outline and hardware layout were traced from it
    (scaled so frets 12/15/17/21 land where the 648 mm scale says).
  - "Isonez Stratocaster Type electric guitar Body and Pickups.jpg" and
    "...Body.jpg", CC BY-SA 4.0: sunburst falloff, pickguard, pole pieces, back.
  - "Squier Stratocaster matching headstock.jpg" CC BY-SA 4.0: tuner row and
    string fan (the logo and the headstock outline are NOT used; the headstock
    here is an original paddle).

Measured body and neck (art/lib/blender/ref_check.py against the irish10567
photo, URL: https://commons.wikimedia.org/wiki/File:Fender_Stratocaster_body_(2008-10-13_14.01.14_by_irish10567).jpg,
CC BY 2.0): the body outline is traced by art/guitar/trace_body.py (BODY_OUTLINE_MM),
front silhouette IoU 0.73 -> 0.996, body 476.1 x 330.8 mm within 0.5 mm of the
photo, board width within 1 mm. measured from the photo too (pickguard traced, hardware by pole-piece dots and hand-picked pixels).

Usage (headless Blender 5.3):
    nice -n 19 blender --background --factory-startup --python-exit-code 1 \\
      --python art/guitar/build_guitar.py -- --out /tmp/guitar-test \\
      [--render front,three,bridge,head] [--export] [--lookdev product] [--tier review] [--alpha]
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, geometry

# A point or size in meters.
V3 = tuple[float, float, float]
# Millimeters to meters.
MM = 0.001

# ---------------------------------------------------------------- dimensions
# Scale length (nut to saddle) in meters.
SCALE = 0.648  # nut to saddle
# Body thickness; the body spans z = -BODY_T/2 .. +BODY_T/2.
BODY_T = 0.045
BODY_TOP = BODY_T / 2
# Top of the 3 mm pickguard stack.
GUARD_TOP = BODY_TOP + 0.003
# Fretboard surface height at the center line, and the underside of the board (m).
BOARD_TOP = 0.0325  # fretboard surface at the center line
BOARD_BOT = 0.0265
# Fret wire height above the board.
FRET_H = 0.0013
# Nut position on x (fret 17 sits at the neck/body join, x = 0); X_SADDLE is the saddle line.
X_NUT = SCALE * (1 - 2 ** (-17 / 12))  # fret 17 sits at the neck/body join (x = 0)
X_SADDLE = X_NUT - SCALE
# Fingerboard radius (9.5 inch).
RADIUS = 0.241  # 9.5 inch fingerboard radius


def fret_d(n: int) -> float:
    """Distance from the nut to fret n (12th-root-of-2 rule)."""
    return SCALE * (1 - 2 ** (-n / 12))


def board_w(d: float) -> float:
    """Neck width at distance d from the nut: 42 mm at the nut, 52.5 at fret 12."""
    return 0.042 + 0.0324 * d


def string_v(i: int, d: float) -> float:
    """Lateral position of string i (0 = low E, +Y) at distance d from the nut."""
    nut, saddle = 0.0365 / 5, 0.0525 / 5
    return (2.5 - i) * (nut + (saddle - nut) * d / SCALE)


def string_z(d: float) -> float:
    """String height: 0.8 mm over fret tops at the nut, ~2 mm at fret 12."""
    return BOARD_TOP + FRET_H + 0.0008 + 0.0012 * d / 0.324


PHOTO_MPP = 181.8 / 399  # mm per px along x of the 1280 px front photo (fret 10..22 on a 648 mm scale)
PHOTO_RY = (52.4 / 121) / PHOTO_MPP  # vertical stretch that makes its pixels square (see trace_body.py)


def ph(col: float, row: float) -> tuple[float, float]:
    """Pixel (col, row) of the front photo after stretching rows by PHOTO_RY (square pixels) to meters.

    Origin = fret 17 on the board center line (col 985, row 473.5).
    """
    return (col - 985) * PHOTO_MPP / 1000, (473.5 * PHOTO_RY - row) * PHOTO_MPP / 1000


# ------------------------------------------------------------------ mesh kit
class M:
    """Accumulates geometry in world meters and turns it into one object."""

    def __init__(self) -> None:
        """Start an empty vertex/face accumulator."""
        self.v: list[V3] = []
        self.f: list[tuple[int, ...]] = []

    def add(self, verts: list[V3], faces: list[tuple[int, ...]]) -> None:
        """Append a sub-mesh, offsetting its face indices."""
        o = len(self.v)
        self.v += verts
        self.f += [tuple(i + o for i in f) for f in faces]

    def box(self, c: V3, s: V3, rz: float = 0.0) -> None:
        """Add an axis-aligned box (center c, size s) rotated by rz about Z."""
        x, y, z = c[0], c[1], c[2]
        hx, hy, hz = s[0] / 2, s[1] / 2, s[2] / 2
        cs, sn = math.cos(rz), math.sin(rz)
        v = [(x + a * hx * cs - b * hy * sn, y + a * hx * sn + b * hy * cs, z + d * hz)
             for d in (-1, 1) for b in (-1, 1) for a in (-1, 1)]
        self.add(v, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)])

    def cyl(self, p0: V3, p1: V3, r0: float, r1: float | None = None, segs: int = 12, caps: bool = True) -> None:
        """Add a (tapered) cylinder from p0 to p1 with radii r0 -> r1, optionally capped."""
        r1 = r0 if r1 is None else r1
        a = Vector(p1) - Vector(p0)
        ax = a.normalized()
        t = Vector((0, 0, 1)) if abs(ax.z) < 0.9 else Vector((1, 0, 0))
        u = ax.cross(t).normalized()
        w = ax.cross(u)
        v: list[V3] = []
        for p, r in ((p0, r0), (p1, r1)):
            for k in range(segs):
                th = 2 * math.pi * k / segs
                q = Vector(p) + (u * math.cos(th) + w * math.sin(th)) * r
                v.append((q.x, q.y, q.z))
        f = [(k, (k + 1) % segs, segs + (k + 1) % segs, segs + k) for k in range(segs)]
        if caps:
            f += [tuple(reversed(range(segs))), tuple(range(segs, 2 * segs))]
        self.add(v, f)

    def lathe(self, c: V3, prof: list[tuple[float, float]], segs: int, flutes: int = 0, depth: float = 0.0) -> None:
        """Surface of revolution about +Z from (radius, height) pairs; optional knurl flutes."""
        v: list[V3] = []
        for r, h in prof:
            for k in range(segs):
                th = 2 * math.pi * k / segs
                rr = r * (1 + depth * math.cos(flutes * th)) if flutes else r
                v.append((c[0] + rr * math.cos(th), c[1] + rr * math.sin(th), c[2] + h))
        f = []
        for j in range(len(prof) - 1):
            for k in range(segs):
                a, b = j * segs + k, j * segs + (k + 1) % segs
                f.append((a, a + segs, b + segs, b))
        f.append(tuple(range(segs)))  # bottom
        f.append(tuple(reversed(range((len(prof) - 1) * segs, len(prof) * segs))))
        self.add(v, f)

    def loft(self, rings: list[list[V3]], caps: bool = True) -> None:
        """Quad skin through equal-length closed rings, with n-gon end caps."""
        n = len(rings[0])
        self.add([p for r in rings for p in r],
                 [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k)
                  for i in range(len(rings) - 1) for k in range(n)])
        if caps:
            self.add(rings[0], [tuple(range(n))])
            self.add(rings[-1], [tuple(reversed(range(n)))])

    def prism(self, pts: list[tuple[float, float]], z0: float, z1: float) -> None:
        """Extrude a 2D outline (any winding, concave allowed) between two heights."""
        area = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
        if area < 0:
            pts = pts[::-1]
        n = len(pts)
        tris = geometry.tessellate_polygon([[Vector((x, y, 0)) for x, y in pts]])
        v = [(x, y, z0) for x, y in pts] + [(x, y, z1) for x, y in pts]
        f = [(t[0] + n, t[1] + n, t[2] + n) for t in tris] + [(t[2], t[1], t[0]) for t in tris]
        f += [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)]
        self.add(v, f)


def finish(m: M, name: str, mat: bpy.types.Material, bevel: float = 0.0, segs: int = 2,
           angle: float = 40.0, smooth: bool = True, hi: bool = True) -> bpy.types.Object:
    """Build the object, fix winding, optionally bevel (applied) and shade."""
    me = bpy.data.meshes.new(name)
    me.from_pydata(m.v, [], m.f)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel > 0 and hi:
        edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > math.radians(angle)]
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=segs, profile=0.6, affect="EDGES", clamp_overlap=True)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(angle))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.append(mat)
    return ob


# ------------------------------------------------------------------ materials
def _principled(mat: bpy.types.Material) -> bpy.types.Node:
    """Reset a material's node tree to Principled BSDF -> Output and return the BSDF node."""
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return bsdf


def noise_rough(mat: bpy.types.Material, bsdf: bpy.types.Node, lo: float, hi: float, scale: float = 250.0) -> None:
    """Drive roughness with fine noise so surfaces are never uniform."""
    nt = mat.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = 6
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = lo, hi
    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    nt.links.new(n.outputs["Fac"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])


def simple(name: str, rgb: tuple[float, float, float], rough: float, metal: float = 0.0, coat: float = 0.0,
           noise: float = 0.0, spec: float = 0.5) -> bpy.types.Material:
    """Plain Principled material from base color rgb, roughness, metallic, optional coat and noise."""
    mat = bpy.data.materials.new(name)
    b = _principled(mat)
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    b.inputs["Specular IOR Level"].default_value = spec
    if coat:
        b.inputs["Coat Weight"].default_value = coat
        b.inputs["Coat Roughness"].default_value = 0.08
    if noise:
        noise_rough(mat, b, max(rough - noise, 0.05), rough + noise)
    return mat


def grain_color(mat: bpy.types.Material, bsdf: bpy.types.Node, base: bpy.types.NodeSocket | None,
                color: tuple[float, float, float], amount: float, scale: tuple[float, float, float]) -> bpy.types.Node:
    """Plain-sawn style grain: stretched noise multiplied into a base color (or constant)."""
    nt = mat.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = scale
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 1.0
    nz.inputs["Detail"].default_value = 5
    nz.inputs["Roughness"].default_value = 0.65
    nz.inputs["Distortion"].default_value = 0.6
    ramp = nt.nodes.new("ShaderNodeMapRange")
    ramp.inputs["To Min"].default_value, ramp.inputs["To Max"].default_value = 1 - amount, 1 + amount * 0.4
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], nz.inputs["Vector"])
    nt.links.new(nz.outputs["Fac"], ramp.inputs["Value"])
    nt.links.new(ramp.outputs["Result"], mix.inputs[7])
    if base is None:
        mix.inputs[6].default_value = (*color, 1)
    else:
        nt.links.new(base, mix.inputs[6])
    nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    return nz


def body_material(sdf: bpy.types.Image, bbox: tuple[float, float, float, float]) -> bpy.types.Material:
    """Three-tone sunburst: edge distance (from an SDF image) drives a color ramp, grain on top."""
    mat = bpy.data.materials.new("body_sunburst")
    b = _principled(mat)
    nt = mat.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    x0, y0, x1, y1 = bbox
    mp.inputs["Location"].default_value = (-x0 / (x1 - x0), -y0 / (y1 - y0), 0)
    mp.inputs["Scale"].default_value = (1 / (x1 - x0), 1 / (y1 - y0), 1)
    tx = nt.nodes.new("ShaderNodeTexImage")
    tx.image = sdf
    tx.interpolation = "Linear"
    tx.extension = "EXTEND"
    sdf.colorspace_settings.name = "Non-Color"
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    # tuned against the Strat sienna-burst photo with art/lib/blender/appearance.py (linear RGB):
    # near-black edge, deep red band, red-brown, copper, amber-brown center
    for pos, col in ((0.0, (0.010, 0.004, 0.004)), (0.12, (0.07, 0.006, 0.003)), (0.30, (0.26, 0.010, 0.002)),
                     (0.50, (0.36, 0.022, 0.003)), (0.75, (0.48, 0.070, 0.012)), (1.0, (0.58, 0.130, 0.025))):
        if pos in (0.0, 1.0):
            cr.elements[0 if pos == 0.0 else 1].position = pos
            cr.elements[0 if pos == 0.0 else 1].color = (*col, 1)
        else:
            e = cr.elements.new(pos)
            e.color = (*col, 1)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], tx.inputs["Vector"])
    nt.links.new(tx.outputs["Color"], ramp.inputs["Fac"])
    nz = grain_color(mat, b, ramp.outputs["Color"], (1, 1, 1), 0.9, (7, 220, 45))
    bump = nt.nodes.new("ShaderNodeBump")  # grain also relief, so the coat glints break up like real figured ash
    bump.inputs["Strength"].default_value = 0.25
    bump.inputs["Distance"].default_value = 0.0008
    nt.links.new(nz.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    b.inputs["Roughness"].default_value = 0.4
    b.inputs["Coat Weight"].default_value = 1.0
    b.inputs["Coat Roughness"].default_value = 0.05
    b.inputs["Coat IOR"].default_value = 1.5
    return mat


def maple_material() -> bpy.types.Material:
    """Maple neck material: figured grain, satin lacquer coat."""
    mat = bpy.data.materials.new("maple_neck")
    b = _principled(mat)
    grain_color(mat, b, None, (0.66, 0.42, 0.17), 0.16, (30, 400, 90))
    b.inputs["Roughness"].default_value = 0.32
    b.inputs["Coat Weight"].default_value = 0.8
    b.inputs["Coat Roughness"].default_value = 0.12
    return mat


def rosewood_material() -> bpy.types.Material:
    """Rosewood fretboard material: dark grain, slight bump, thin coat."""
    mat = bpy.data.materials.new("rosewood_board")
    b = _principled(mat)
    grain_color(mat, b, None, (0.095, 0.045, 0.028), 0.45, (40, 500, 120))
    b.inputs["Roughness"].default_value = 0.5
    b.inputs["Coat Weight"].default_value = 0.12
    nz = mat.node_tree.nodes.new("ShaderNodeBump")
    nz.inputs["Strength"].default_value = 0.08
    nz.inputs["Distance"].default_value = 0.0004
    tc = mat.node_tree.nodes.new("ShaderNodeTexCoord")
    n = mat.node_tree.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 900
    mat.node_tree.links.new(tc.outputs["Object"], n.inputs["Vector"])
    mat.node_tree.links.new(n.outputs["Fac"], nz.inputs["Height"])
    mat.node_tree.links.new(nz.outputs["Normal"], b.inputs["Normal"])
    return mat


def string_material(name: str, wound: bool) -> bpy.types.Material:
    """Steel string material; wound strings get a helical bump along the string axis."""
    mat = simple(name, (0.62, 0.62, 0.64), 0.34, metal=1.0, noise=0.08, spec=0.6)
    if wound:  # helical winding as a bump along the string's X axis
        nt = mat.node_tree
        b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
        tc = nt.nodes.new("ShaderNodeTexCoord")
        wv = nt.nodes.new("ShaderNodeTexWave")
        wv.wave_type = "BANDS"
        wv.bands_direction = "X"
        wv.inputs["Scale"].default_value = 900
        wv.inputs["Distortion"].default_value = 0.4
        bm = nt.nodes.new("ShaderNodeBump")
        bm.inputs["Strength"].default_value = 0.6
        bm.inputs["Distance"].default_value = 0.0002
        nt.links.new(tc.outputs["Object"], wv.inputs["Vector"])
        nt.links.new(wv.outputs["Fac"], bm.inputs["Height"])
        nt.links.new(bm.outputs["Normal"], b.inputs["Normal"])
    return mat


def make_materials(sdf: bpy.types.Image, bbox: tuple[float, float, float, float]) -> dict[str, bpy.types.Material]:
    """Build every material the guitar needs, keyed by part name."""
    return {
        "body": body_material(sdf, bbox),
        "maple": maple_material(),
        "rosewood": rosewood_material(),
        "guard_w": simple("guard_white", (0.70, 0.68, 0.58), 0.38, noise=0.07, coat=0.15),
        "guard_k": simple("guard_black", (0.03, 0.03, 0.03), 0.45),
        "cover": simple("pickup_cover", (0.64, 0.58, 0.42), 0.42, noise=0.06),
        "knob": simple("knob", (0.68, 0.64, 0.50), 0.30, noise=0.08, coat=0.2),
        "nut": simple("nut_bone", (0.84, 0.80, 0.66), 0.42, noise=0.05),
        "slot": simple("slot_black", (0.025, 0.025, 0.025), 0.5),
        "chrome": simple("chrome", (0.86, 0.87, 0.88), 0.27, metal=1.0, noise=0.07),
        "steel": simple("pole_steel", (0.46, 0.46, 0.48), 0.36, metal=1.0, noise=0.1),
        "fret": simple("fret_nickel", (0.76, 0.75, 0.71), 0.24, metal=1.0, noise=0.06),
        "str_plain": string_material("string_plain", False),
        "str_wound": string_material("string_wound", True),
        "plastic_k": simple("black_plastic", (0.035, 0.035, 0.037), 0.4, noise=0.08),
    }


# --------------------------------------------------------------------- shapes
# Body outline control points in mm (x toward the neck, y toward the bass side, origin at the
# fret-17 pocket line on the center line), traced from the front photo by trace_body.py.
BODY_OUTLINE_MM = [
    (-328.7, 152.0), (-342.7, 145.5), (-357.1, 135.3), (-374.9, 115.6), (-387.4, 96.3), (-397.0, 77.1),
    (-404.2, 57.0), (-413.4, 7.0), (-416.8, -0.6), (-415.3, -13.7), (-415.2, -71.2), (-411.4, -93.4),
    (-403.3, -117.6), (-393.4, -135.0), (-383.4, -146.5), (-368.1, -158.1), (-348.2, -167.3), (-326.8, -171.9),
    (-302.6, -172.6), (-273.9, -168.5), (-245.6, -160.4), (-175.6, -129.2), (-151.1, -121.8), (-133.6, -121.3),
    (-120.0, -123.2), (-71.9, -138.8), (-45.0, -143.4), (-17.5, -140.2), (-5.9, -135.3), (1.8, -129.4),
    (5.5, -124.0), (6.7, -118.0), (5.3, -112.3), (1.4, -107.5), (-5.7, -103.6), (-35.8, -95.5),
    (-49.4, -84.0), (-56.4, -66.4), (-55.6, -46.0), (-52.2, -36.6), (-46.0, -31.0), (-12.0, -30.3),
    (-0.8, -27.9), (-0.1, 24.5), (-1.3, 27.8), (-9.3, 35.4), (-11.9, 41.5), (-13.0, 51.8),
    (-10.6, 64.3), (-5.2, 74.0), (1.9, 80.1), (37.5, 84.7), (49.9, 89.6), (52.5, 95.6),
    (57.5, 98.4), (58.8, 101.8), (57.4, 108.9), (52.2, 116.0), (41.4, 123.9), (26.5, 129.9),
    (7.7, 133.0), (-9.1, 133.5), (-51.4, 126.7), (-106.5, 112.9), (-134.0, 112.1), (-160.0, 118.0),
    (-248.8, 151.3), (-272.7, 156.5), (-298.2, 157.9),
]
# Pickguard outline (mm, same frame), traced from the photo's near-white pixels by trace_body.py.
GUARD_OUTLINE_MM = [
    (-236.0, 72.9), (-251.2, 64.9), (-258.6, 55.8), (-263.2, 40.0), (-289.1, 38.8), (-292.3, 35.8),
    (-293.8, 28.7), (-294.9, -40.6), (-290.9, -45.8), (-282.1, -46.4), (-274.5, -44.9), (-267.3, -38.4),
    (-262.8, -39.5), (-262.9, -61.5), (-268.9, -88.8), (-267.6, -91.3), (-261.4, -93.2), (-260.4, -96.5),
    (-261.6, -99.2), (-264.5, -99.8), (-268.8, -94.0), (-272.3, -94.1), (-292.8, -118.1), (-295.7, -123.2),
    (-293.3, -129.6), (-294.2, -134.1), (-297.2, -135.5), (-305.1, -134.7), (-308.8, -139.1), (-309.3, -146.2),
    (-305.8, -152.2), (-301.3, -155.0), (-294.8, -155.8), (-270.2, -152.6), (-223.9, -136.0), (-174.9, -113.5),
    (-145.2, -105.8), (-130.0, -105.9), (-116.8, -108.1), (-64.1, -126.5), (-52.0, -128.6), (-28.3, -130.2),
    (-8.2, -126.4), (-1.9, -129.7), (1.4, -129.0), (1.9, -125.5), (-4.4, -117.8), (-29.1, -112.9),
    (-46.9, -103.4), (-53.5, -97.2), (-59.4, -88.1), (-65.9, -70.0), (-66.4, -58.4), (-64.6, -49.3),
    (-62.5, -46.4), (-55.8, -44.0), (-54.1, -37.9), (-62.0, -21.5), (-69.9, -19.3), (-71.9, -16.7),
    (-74.6, 5.1), (-72.7, 24.0), (-70.8, 26.6), (-64.9, 28.9), (-35.3, 29.9), (-29.9, 41.3),
    (-30.1, 47.0), (-32.2, 50.8), (-39.1, 52.7), (-72.2, 47.6), (-107.1, 47.9), (-131.1, 53.0),
    (-189.3, 73.1), (-218.0, 75.9),
]


def catmull(pts: list[tuple[float, float]], n: int, tension_corners: set[int] | None = None) -> list[tuple[float, float]]:
    """Closed Catmull-Rom spline resampled to n points evenly by arc length."""
    k = len(pts)
    dense: list[tuple[float, float]] = []
    for i in range(k):
        p0, p1, p2, p3 = (np.array(pts[(i + j) % k]) for j in (-1, 0, 1, 2))
        for t in np.linspace(0, 1, 24, endpoint=False):
            dense.append(tuple(0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)))
    a = np.array(dense + [dense[0]])
    seg = np.hypot(*np.diff(a, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    u = np.linspace(0, s[-1], n, endpoint=False)
    return list(zip(np.interp(u, s, a[:, 0]), np.interp(u, s, a[:, 1])))


def sdf_image(outline: list[tuple[float, float]]) -> tuple[bpy.types.Image, tuple[float, float, float, float]]:
    """Distance to the body outline (0 at the edge, 1 at 11 cm in) baked to a float image."""
    o = np.array(outline)
    x0, y0 = o.min(axis=0) - 0.01
    x1, y1 = o.max(axis=0) + 0.01
    w, h = 384, int(384 * (y1 - y0) / (x1 - x0))
    gx, gy = np.meshgrid(np.linspace(x0, x1, w), np.linspace(y0, y1, h))
    d = np.full((h, w), 9.0)
    b = np.roll(o, -1, axis=0)
    for p, q in zip(o, b):
        e = q - p
        t = np.clip(((gx - p[0]) * e[0] + (gy - p[1]) * e[1]) / (e @ e), 0, 1)
        d = np.minimum(d, np.hypot(gx - (p[0] + t * e[0]), gy - (p[1] + t * e[1])))
    v = np.clip(d / 0.11, 0, 1)
    im = bpy.data.images.new("body_sdf", w, h, float_buffer=True, alpha=False)
    px = np.ones((h, w, 4), dtype=np.float32)
    px[..., :3] = v[..., None]
    im.pixels.foreach_set(px.ravel())
    im.pack()
    return im, (float(x0), float(y0), float(x1), float(y1))


# ---------------------------------------------------------------------- parts
def build_body(mt: dict[str, bpy.types.Material], hi: bool, outline: list[tuple[float, float]]) -> bpy.types.Object:
    """Body: extruded double-cutaway outline with bevelled edges."""
    m = M()
    m.prism(outline, -BODY_TOP, BODY_TOP)
    return finish(m, "body", mt["body"], bevel=0.0055 if hi else 0.004, segs=4 if hi else 1, hi=True)


def build_guard(mt: dict[str, bpy.types.Material], hi: bool) -> list[bpy.types.Object]:
    """Pickguard: three stacked laminate layers (white, black, white) just above the body top."""
    pts = catmull([(x * MM, y * MM) for x, y in GUARD_OUTLINE_MM], 120 if hi else 48)
    out = []
    for k, (key, z0) in enumerate((("guard_w", 0.0), ("guard_k", 0.001), ("guard_w", 0.002))):
        m = M()
        m.prism(pts, BODY_TOP + z0, BODY_TOP + z0 + 0.001)
        out.append(finish(m, f"guard{k}", mt[key], bevel=0.0003 if hi else 0, segs=1, angle=60, hi=hi))
    return out


def build_neck(mt: dict[str, bpy.types.Material], hi: bool) -> list[bpy.types.Object]:
    """Neck: radiused rosewood fretboard over a maple neck, measured from the reference photo."""
    d_end = fret_d(21) + 0.018  # board end measured from the photo (fret 22 + 7 mm)
    ds = [d_end * i / (14 if hi else 5) for i in range(15 if hi else 6)]
    ny = 9 if hi else 5
    # fretboard: radiused top, flat bottom
    rings = []
    for d in ds:
        hw = board_w(d) / 2
        ys = [-hw + 2 * hw * k / (ny - 1) for k in range(ny)]
        ring = [(X_NUT - d, y, BOARD_TOP - (RADIUS - math.sqrt(RADIUS ** 2 - y * y))) for y in ys]
        ring += [(X_NUT - d, hw, BOARD_BOT), (X_NUT - d, -hw, BOARD_BOT)]
        rings.append(ring)
    mb = M()
    mb.loft(rings)
    board = finish(mb, "fretboard", mt["rosewood"], bevel=0.0006, segs=2, angle=50, hi=hi)
    # neck wood: flat top, D-shaped back
    k_back = 17 if hi else 9
    rings = []
    for d in [d_end * 1.04 * i / (9 if hi else 4) for i in range(10 if hi else 5)]:
        hw = board_w(d) / 2 - 0.0002
        depth = 0.0145 + 0.0035 * d / 0.46
        ring = []
        for k in range(k_back):
            y = hw - 2 * hw * k / (k_back - 1)
            t = abs(y / hw)
            ring.append((X_NUT - d, y, BOARD_BOT - depth * (1 - t ** 2.6) ** (1 / 2.6)))
        rings.append(ring)
    mn = M()
    mn.loft(rings)
    neck = finish(mn, "neck", mt["maple"], hi=hi)
    return [board, neck]


def build_frets(mt: dict[str, bpy.types.Material], hi: bool) -> bpy.types.Object:
    """Build the 21 fret wires with a crowned profile, spaced by the equal-temperament rule."""
    m = M()
    prof = ([(-1.2, -0.4), (-1.1, 0.6), (-0.75, 1.05), (0, 1.3), (0.75, 1.05), (1.1, 0.6), (1.2, -0.4)] if hi
            else [(-1.2, -0.3), (-0.6, 1.3), (0.6, 1.3), (1.2, -0.3)])
    ny = 9 if hi else 4
    for n in range(1, 22):
        d = fret_d(n)
        hw = board_w(d) / 2 - 0.0002
        rings = []
        for j in range(ny):
            y = -hw + 2 * hw * j / (ny - 1)
            z0 = BOARD_TOP - (RADIUS - math.sqrt(RADIUS ** 2 - y * y))
            rings.append([(X_NUT - d + dx * MM, y, z0 + dz * MM) for dx, dz in prof])
        m.loft(rings)
    return finish(m, "frets", mt["fret"], angle=70, hi=hi)


def build_inlays(mt: dict[str, bpy.types.Material], hi: bool) -> bpy.types.Object:
    """Build the dot inlays (double dot at fret 12)."""
    m = M()
    for n in (3, 5, 7, 9, 12, 15, 17, 19, 21):
        xm = X_NUT - (fret_d(n) + fret_d(n - 1)) / 2
        ys = (-0.0065, 0.0065) if n == 12 else (0.0,)
        for y in ys:
            w = board_w(fret_d(n))
            m.cyl((xm, y * w / 0.0525 * 1.0, BOARD_TOP - 0.0003 - (RADIUS - math.sqrt(RADIUS ** 2 - y * y))),
                  (xm, y, BOARD_TOP + 0.0001 - (RADIUS - math.sqrt(RADIUS ** 2 - y * y))), 0.0028, segs=20 if hi else 8)
    return finish(m, "inlays", mt["nut"], smooth=False)


def build_head(mt: dict[str, bpy.types.Material], hi: bool) -> list[bpy.types.Object]:
    """Headstock outline, plus its tuner holes and details, from photo-traced points."""
    uv = [(-2, 21), (15, 26), (60, 30), (120, 32), (165, 32), (184, 27), (192, 17), (195, 6), (193, -5), (186, -15),
          (168, -22), (120, -25), (60, -24), (25, -22), (-2, -21)]
    pts = [(X_NUT + u * MM, v * MM) for u, v in catmull([(float(u), float(v)) for u, v in uv], 96 if hi else 48)]
    m = M()
    m.prism(pts, BOARD_BOT - 0.0140, BOARD_BOT)
    head = finish(m, "headstock", mt["maple"], bevel=0.0012, segs=2, hi=hi)
    n = M()
    n.box((X_NUT + 0.0016, 0, BOARD_BOT + 0.0043), (0.0036, 0.0425, 0.0086))
    nut = finish(n, "nut", mt["nut"], bevel=0.0005, segs=1, angle=50, hi=hi)
    return [head, nut]


def build_tuners(mt: dict[str, bpy.types.Material], hi: bool) -> bpy.types.Object:
    """Six tuning machines: bushings, posts and caps."""
    m = M()
    sg = 14 if hi else 6
    for i in range(6):
        x, y = X_NUT + 0.028 + 0.0255 * i, 0.013
        m.cyl((x, y, BOARD_BOT - 0.0002), (x, y, BOARD_BOT + 0.0018), 0.0050, segs=sg)  # bushing
        m.cyl((x, y, BOARD_BOT), (x, y, BOARD_BOT + 0.0080), 0.0031, segs=sg)  # post
        m.cyl((x, y, BOARD_BOT + 0.0078), (x, y, BOARD_BOT + 0.0090), 0.0037, segs=sg)  # post cap
        m.cyl((x, y, BOARD_BOT - 0.0065), (x, 0.037, BOARD_BOT - 0.0065), 0.0016, segs=6)  # worm shaft
        m.cyl((x, 0.037, BOARD_BOT - 0.0065), (x, 0.0415, BOARD_BOT - 0.0065), 0.0058, 0.0050, segs=sg)  # button
        m.cyl((x, 0.0415, BOARD_BOT - 0.0065), (x, 0.0427, BOARD_BOT - 0.0065), 0.0045, segs=sg)
    return finish(m, "tuners", mt["chrome"], bevel=0.0002, segs=1, angle=60, hi=hi)


def build_strings(mt: dict[str, bpy.types.Material], hi: bool, saddle_x: list[float]) -> list[bpy.types.Object]:
    """Six strings from the nut to the saddle positions, thicker strings first."""
    rad = [0.00060, 0.00048, 0.00036, 0.00024, 0.00018, 0.00014]
    out = []
    for i in range(6):
        m = M()
        sg = 10 if hi else 3
        xs = saddle_x[i]
        pts = [(X_NUT + 0.028 + 0.0255 * i, 0.013, 0.0312),
               (X_NUT, string_v(i, 0), string_z(0)),
               (xs, string_v(i, X_NUT - xs), string_z(X_NUT - xs) - 0.0004),
               (xs - 0.012, string_v(i, X_NUT - xs + 0.012), string_z(X_NUT - xs) - 0.0016)]
        for a, b in zip(pts, pts[1:]):
            m.cyl(a, b, rad[i], segs=sg)
        out.append(finish(m, f"string{i}", mt["str_wound" if i < 3 else "str_plain"], smooth=hi, hi=hi))
    return out


def build_bridge(mt: dict[str, bpy.types.Material], hi: bool) -> tuple[list[bpy.types.Object], list[float]]:
    """Bridge plate, saddles and screws; also returns the saddle x positions the strings use."""
    cx = X_SADDLE - 0.0285  # photo: plate 46.5 x 88 mm centered 270.6 mm behind fret 17, y -3.7 mm
    plate = M()
    plate.box((cx, -0.0037, BODY_TOP + 0.0015), (0.0465, 0.088, 0.0030))
    sx = [X_SADDLE - o * MM for o in (3.0, 1.5, 0.5, 4.0, 0.0, 2.5)]
    sad, scr = M(), M()
    sg = 10 if hi else 5
    for i in range(6):
        d = X_NUT - sx[i]
        y = string_v(i, d)
        top = string_z(d) - 0.0006
        base = BODY_TOP + 0.0030
        sad.box((sx[i], y, base + 0.0020), (0.0140, 0.0098, 0.0040))
        sad.box((sx[i] + 0.0030, y, (base + top) / 2), (0.0045, 0.0092, top - base))
        sad.cyl((sx[i] - 0.0030, y, base), (sx[i] - 0.0030, y, base + 0.0085), 0.0011, segs=sg)
        sad.cyl((sx[i] - 0.0045, y, base), (sx[i] - 0.0045, y, base + 0.0085), 0.0011, segs=sg)
        sad.cyl((sx[i] - 0.0020, y, base + 0.0020), (sx[i] - 0.0135, y, base + 0.0020), 0.0014, segs=sg)
        scr.cyl((cx + 0.0175, (2.5 - i) * 0.0125, BODY_TOP + 0.0030), (cx + 0.0175, (2.5 - i) * 0.0125, BODY_TOP + 0.0042), 0.0024, segs=sg)
    return [finish(plate, "trem_plate", mt["chrome"], bevel=0.0008, segs=2, angle=50, hi=hi),
            finish(sad, "saddles", mt["chrome"], bevel=0.0003, segs=1, angle=50, hi=hi),
            finish(scr, "trem_screws", mt["steel"], hi=hi)], sx


def build_pickups(mt: dict[str, bpy.types.Material], hi: bool) -> list[bpy.types.Object]:
    """Three single-coil pickups with slightly tilted pole pieces and covers."""
    cov, pol, scr = M(), M(), M()
    heights = (0.0323, 0.0326, 0.0329, 0.0326, 0.0323, 0.0321)
    sg = 10 if hi else 6
    # centers/tilts from the pole-piece dots in the photo (x mm, tilt deg): dots at -216 (11 deg), -158.5, -99.3
    for xm, tilt in ((-0.216, -11.0), (-0.1585, -5.0), (-0.0993, 0.0)):
        x, y0, rz = xm, 0.003, math.radians(tilt)
        cs, sn = math.cos(rz), math.sin(rz)
        cov.box((x, y0, (GUARD_TOP + 0.0315) / 2), (0.0185, 0.0735, 0.0315 - GUARD_TOP), rz=rz)
        for i in range(6):
            v = string_v(i, X_NUT - x)
            px_, py_ = x - v * sn, y0 + v * cs
            pol.cyl((px_, py_, 0.0300), (px_, py_, heights[i]), 0.00235, segs=sg)
        for t in (-0.0395, 0.0395):
            scr.cyl((x - t * sn, y0 + t * cs, GUARD_TOP), (x - t * sn, y0 + t * cs, GUARD_TOP + 0.0016), 0.0022, segs=sg)
    return [finish(cov, "pickup_covers", mt["cover"], bevel=0.0030, segs=3, angle=50, hi=hi),
            finish(pol, "pole_pieces", mt["steel"], bevel=0.0002, segs=1, angle=50, hi=hi),
            finish(scr, "pickup_screws", mt["chrome"], hi=hi)]


def build_controls(mt: dict[str, bpy.types.Material], hi: bool) -> list[bpy.types.Object]:
    """Knobs, switch, jack plate, strap buttons and small screws, placed from photo pixels."""
    knobs = M()
    prof = [(0.0108, 0.0), (0.0108, 0.0012), (0.0092, 0.0020), (0.0079, 0.0030), (0.0079, 0.0098), (0.0072, 0.0126),
            (0.0058, 0.0140), (0.0030, 0.0140), (0.0022, 0.0136)]
    for px, py in ((483, 575), (438, 664), (362, 746)):  # volume, tone 1, tone 2 (photo px)
        x, y = ph(px, py)
        knobs.lathe((x, y, GUARD_TOP), prof, 48 if hi else 16, flutes=24 if hi else 0, depth=0.012)
    parts = [finish(knobs, "knobs", mt["knob"], bevel=0, angle=55, hi=hi)]
    ang = math.radians(41.6)  # slot direction measured on the photo
    cx, cy = ph(548, 677)
    sl = M()
    sl.box((cx, cy, GUARD_TOP + 0.0003), (0.0330, 0.0032, 0.0008), rz=ang)
    parts.append(finish(sl, "switch_slot", mt["slot"], hi=hi))
    tip = M()
    tx, ty = ph(516, 702)
    tip.box((tx, ty, GUARD_TOP + 0.0050), (0.0040, 0.0090, 0.0100), rz=ang + math.pi / 2)
    parts.append(finish(tip, "switch_tip", mt["nut"], bevel=0.0007, segs=2, angle=50, hi=hi))
    hw = M()
    for t in (-1, 1):
        hw.cyl((cx + t * 0.0205 * math.cos(ang), cy + t * 0.0205 * math.sin(ang), GUARD_TOP),
               (cx + t * 0.0205 * math.cos(ang), cy + t * 0.0205 * math.sin(ang), GUARD_TOP + 0.0012), 0.0025, segs=10 if hi else 6)
    # guard screws
    for px, py in ((428, 334), (548, 296), (671, 336), (905, 347), (423, 549), (581, 641), (585, 688), (813, 703),
                   (464, 743), (948, 714)):  # guard screws (photo px)
        x, y = ph(px, py)
        hw.cyl((x, y, GUARD_TOP), (x, y, GUARD_TOP + 0.0011), 0.0023, segs=10 if hi else 6)
    # jack plate (oval) with ferrule and hole, strap buttons
    ang_j = math.radians(44.0)
    jx, jy = ph(295, 625)
    pts = [(jx + 0.026 * math.cos(t) * math.cos(ang_j) - 0.0115 * math.sin(t) * math.sin(ang_j),
            jy + 0.026 * math.cos(t) * math.sin(ang_j) + 0.0115 * math.sin(t) * math.cos(ang_j))
           for t in [2 * math.pi * k / (48 if hi else 20) for k in range(48 if hi else 20)]]
    jp = M()
    jp.prism(pts, BODY_TOP, BODY_TOP + 0.0018)
    jp.cyl((jx, jy, BODY_TOP + 0.0018), (jx, jy, BODY_TOP + 0.0042), 0.0070, segs=6)
    parts.append(finish(jp, "jack_plate", mt["chrome"], bevel=0.0007, segs=1, angle=50, hi=hi))
    hole = M()
    hole.cyl((jx, jy, BODY_TOP + 0.0043), (jx, jy, BODY_TOP + 0.0046), 0.0042, segs=16 if hi else 8)
    parts.append(finish(hole, "jack_hole", mt["slot"], hi=hi))
    sb = M()
    sg = 14 if hi else 8
    bx = -0.4168
    sb.cyl((bx + 0.0005, 0, 0), (bx - 0.0020, 0, 0), 0.0070, segs=sg)
    sb.cyl((bx, 0, 0), (bx - 0.0060, 0, 0), 0.0032, segs=sg)
    sb.cyl((bx - 0.0060, 0, 0), (bx - 0.0098, 0, 0), 0.0078, 0.0070, segs=sg)
    hx, hy = ph(1098, 262 * PHOTO_RY)
    sb.cyl((hx - 0.0005, hy, 0), (hx + 0.0020, hy, 0), 0.0070, segs=sg)
    sb.cyl((hx, hy, 0), (hx + 0.0060, hy, 0), 0.0032, segs=sg)
    sb.cyl((hx + 0.0060, hy, 0), (hx + 0.0098, hy, 0), 0.0078, 0.0070, segs=sg)
    parts.append(finish(sb, "strap_buttons", mt["chrome"], bevel=0.0004, segs=1, angle=50, hi=hi))
    parts.append(finish(hw, "small_screws", mt["chrome"], hi=hi))
    return parts


def build_string_tree(mt: dict[str, bpy.types.Material], hi: bool) -> bpy.types.Object:
    """String tree (retainer) near the nut end of the headstock."""
    m = M()
    x = X_NUT + 0.024
    m.cyl((x, -0.0105, BOARD_BOT), (x, -0.0105, BOARD_BOT + 0.0045), 0.0020, segs=8)
    m.box((x, -0.0105, BOARD_BOT + 0.0046), (0.0060, 0.0140, 0.0012))
    return finish(m, "string_tree", mt["chrome"], bevel=0.0002, segs=1, angle=50, hi=hi)


def build_guitar(hi: bool) -> tuple[list[bpy.types.Object], dict[str, bpy.types.Material]]:
    """Create every part; returns the objects and the material table."""
    outline = catmull([(x * MM, y * MM) for x, y in BODY_OUTLINE_MM], 420 if hi else 96)
    sdf, bbox = sdf_image(outline)
    mt = make_materials(sdf, bbox)
    objs = [build_body(mt, hi, outline), *build_guard(mt, hi), *build_neck(mt, hi), build_frets(mt, hi), build_inlays(mt, hi),
            *build_head(mt, hi), build_tuners(mt, hi), build_string_tree(mt, hi), *build_pickups(mt, hi),
            *build_controls(mt, hi)]
    bridge, sx = build_bridge(mt, hi)
    objs += bridge + build_strings(mt, hi, sx)
    return objs, mt


# ---------------------------------------------------------------------- render
def setup_studio() -> None:
    """Configure Cycles, color management, world and a three-light studio for review renders."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.render.threads_mode = "FIXED"
    sc.render.threads = 6
    sc.cycles.samples = 64
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 1280, 960
    sc.view_settings.view_transform = "Khronos PBR Neutral"
    sc.view_settings.exposure = -1.4
    w = bpy.data.worlds.new("studio")
    sc.world = w
    nt = w.node_tree
    bg = nt.nodes["Background"]
    bg.inputs["Color"].default_value = (0.30, 0.31, 0.33, 1)
    bg.inputs["Strength"].default_value = 0.6
    # backdrop: a big plane under the guitar, lighter at the center
    bpy.ops.mesh.primitive_plane_add(size=6, location=(0.12, 0, -BODY_TOP - 0.0006))
    fl = bpy.context.active_object
    fm = bpy.data.materials.new("backdrop")
    b = _principled(fm)
    gt = fm.node_tree.nodes.new("ShaderNodeTexGradient")
    gt.gradient_type = "SPHERICAL"
    tc = fm.node_tree.nodes.new("ShaderNodeTexCoord")
    mp = fm.node_tree.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (0.55, 0.55, 0.55)
    mp.inputs["Location"].default_value = (-0.07, 0, 0)
    cr = fm.node_tree.nodes.new("ShaderNodeValToRGB")
    cr.color_ramp.elements[0].color = (0.82, 0.82, 0.80, 1)
    cr.color_ramp.elements[1].color = (0.34, 0.34, 0.35, 1)
    fm.node_tree.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    fm.node_tree.links.new(mp.outputs["Vector"], gt.inputs["Vector"])
    fm.node_tree.links.new(gt.outputs["Fac"], cr.inputs["Fac"])
    fm.node_tree.links.new(cr.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.8
    fl.data.materials.append(fm)
    tgt = bpy.data.objects.new("target", None)
    tgt.location = (0.1, 0, 0)
    sc.collection.objects.link(tgt)

    def area(name: str, loc: V3, size: float, energy: float, shape: str = "RECTANGLE", sy: float | None = None) -> None:
        """Add an area light named name at loc (energy in watts)."""
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy, ld.size, ld.shape = energy, size, shape
        if sy:
            ld.size_y = sy
        ob = bpy.data.objects.new(name, ld)
        ob.location = loc
        sc.collection.objects.link(ob)
        c = ob.constraints.new("TRACK_TO")
        c.target, c.track_axis, c.up_axis = tgt, "TRACK_NEGATIVE_Z", "UP_Y"

    area("key", (-0.95, -0.75, 0.75), 1.0, 90, sy=0.7)
    area("rim", (0.9, 0.8, 0.45), 0.3, 70, sy=1.2)
    area("top", (0.05, 0.15, 1.9), 0.6, 14, sy=1.6)
    area("fill", (0.7, -1.0, 0.5), 1.0, 25)


def render_view(name: str, loc: V3, target: V3, lens: float, out: Path, ortho: float = 0.0) -> None:
    """Render one named camera view to out; ortho > 0 switches to an orthographic camera."""
    sc = bpy.context.scene
    cam = bpy.data.objects.get("cam") or bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    if cam.name not in sc.collection.objects:
        sc.collection.objects.link(cam)
    cam.location = loc
    cam.data.lens = lens
    cam.data.type = "ORTHO" if ortho else "PERSP"
    if ortho:
        cam.data.ortho_scale = ortho
    d = Vector(target) - Vector(loc)
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cam.data.dof.use_dof = not ortho
    cam.data.dof.focus_distance = d.length
    cam.data.dof.aperture_fstop = 11
    sc.camera = cam
    sc.render.filepath = str(out / f"{name}.png")
    bpy.ops.render.render(write_still=True)


# Review cameras: name -> (location, target, lens mm, ortho scale or 0).
VIEWS = {
    "front": ((0.03, 0, 1.55), (0.03, 0, 0), 50, 0.0),
    "three": ((-0.35, -1.15, 0.70), (0.02, 0.0, 0.02), 62, 0.0),
    "bridge": ((-0.42, -0.30, 0.34), (-0.15, 0.0, 0.03), 80, 0.0),
    "body": ((-0.17, 0.0, 0.62), (-0.17, 0.0, 0.0), 50, 0.0),
    "head": ((0.38, -0.28, 0.36), (0.50, 0.0, 0.03), 80, 0.0),
}


# ---------------------------------------------------------------- game export
# Game-export material groups: name -> (texture px, metallic value baked into the ORM map, source material names).
GROUPS: dict[str, tuple[int, float, set[str]]] = {
    # group: (texture px, metallic, source material names)
    "wood": (2048, 0.0, {"body_sunburst", "maple_neck", "rosewood_board"}),
    "plastic": (1024, 0.0, {"guard_white", "guard_black", "pickup_cover", "knob", "nut_bone", "slot_black"}),
    "metal": (1024, 1.0, {"chrome", "pole_steel", "fret_nickel", "string_plain", "string_wound"}),
}
# Wood roughness is baked as the coat-adjusted look (finish gloss) so no clearcoat extension is needed.
WOOD_ROUGH = {"body_sunburst": 0.13, "maple_neck": 0.22, "rosewood_board": 0.5}


def _select(objs: list[bpy.types.Object]) -> None:
    """Select exactly objs and make the first one active (bake operators need this)."""
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def _bsdf(mat: bpy.types.Material) -> bpy.types.Node:
    """Return the Principled BSDF node of a material."""
    return next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def bake_pass(ob: bpy.types.Object, img: bpy.types.Image, kind: str, **kw: object) -> None:
    """Bake one pass of every material on ob into img (an image node is made active in each)."""
    for slot in ob.material_slots:
        nt = slot.material.node_tree
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = img
        nt.nodes.active = node
        node.select = True
    _select([ob])
    bpy.ops.object.bake(type=kind, margin=8, use_clear=True, **kw)
    for slot in ob.material_slots:
        nt = slot.material.node_tree
        nt.nodes.remove(nt.nodes.active)


def new_img(name: str, px: int, linear: bool) -> bpy.types.Image:
    """Create a square image; linear=True marks it Non-Color (data maps), else sRGB."""
    im = bpy.data.images.new(name, px, px, alpha=False)
    im.colorspace_settings.name = "Non-Color" if linear else "sRGB"
    return im


def export_game(out: Path, objs: list[bpy.types.Object]) -> None:
    """Join into three material groups, bake textures, rebuild as image-only Principled and export a GLB."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.render.threads_mode = "FIXED"
    sc.render.threads = 6
    sc.cycles.samples = 24
    tex_dir = out / "tex"
    tex_dir.mkdir(exist_ok=True)
    by_group: dict[str, list[bpy.types.Object]] = {g: [] for g in GROUPS}
    for o in objs:
        gname = next(g for g, (_, _, names) in GROUPS.items() if o.data.materials[0].name in names)
        by_group[gname].append(o)
    rot = Matrix(((0, -1, 0, 0), (0, 0, -1, 0), (1, 0, 0, 0), (0, 0, 0, 1)))  # X (neck) -> +Y up, face -> +Z
    for g, members in by_group.items():
        px, metal, _ = GROUPS[g]
        _select(members)
        bpy.ops.object.join()
        ob = bpy.context.active_object
        ob.name = f"guitar_{g}"
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004)
        bpy.ops.object.mode_set(mode="OBJECT")
        mats = [s.material for s in ob.material_slots]
        for m in mats:  # color pass ignores metals, so bake with metallic off; coat is replaced by roughness
            b = _bsdf(m)
            b.inputs["Metallic"].default_value = 0.0
            b.inputs["Coat Weight"].default_value = 0.0
            if m.name in WOOD_ROUGH:
                for lk in list(b.inputs["Roughness"].links):
                    m.node_tree.links.remove(lk)
                b.inputs["Roughness"].default_value = WOOD_ROUGH[m.name]
        col, rgh, ao, nrm = (new_img(f"{g}_{k}", px, k != "base") for k in ("base", "rough", "ao", "normal"))
        bake_pass(ob, col, "DIFFUSE", pass_filter={"COLOR"})
        bake_pass(ob, rgh, "ROUGHNESS")
        bake_pass(ob, ao, "AO")
        bake_pass(ob, nrm, "NORMAL")
        a = np.array(ao.pixels[:]).reshape(-1, 4)
        r = np.array(rgh.pixels[:]).reshape(-1, 4)
        orm = np.ones_like(a, dtype=np.float32)
        orm[:, 0], orm[:, 1], orm[:, 2] = a[:, 0], r[:, 0], metal
        omap = new_img(f"{g}_orm", px, True)
        omap.pixels.foreach_set(orm.ravel())
        for im, suffix in ((col, "base"), (omap, "orm"), (nrm, "normal")):
            im.filepath_raw = str(tex_dir / f"guitar_{g}_{suffix}.png")
            im.file_format = "PNG"
            im.save()
        # final material: Principled with image textures only
        fm = bpy.data.materials.new(f"guitar_{g}")
        nt = fm.node_tree
        nt.nodes.clear()
        o = nt.nodes.new("ShaderNodeOutputMaterial")
        b = nt.nodes.new("ShaderNodeBsdfPrincipled")
        nt.links.new(b.outputs["BSDF"], o.inputs["Surface"])
        tb = nt.nodes.new("ShaderNodeTexImage")
        tb.image = col
        nt.links.new(tb.outputs["Color"], b.inputs["Base Color"])
        to = nt.nodes.new("ShaderNodeTexImage")
        to.image = omap
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(to.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], b.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], b.inputs["Metallic"])
        grp = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        grp.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
        gn = nt.nodes.new("ShaderNodeGroup")
        gn.node_tree = grp
        nt.links.new(sep.outputs["Red"], gn.inputs["Occlusion"])
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = nrm
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
        ob.data.materials.clear()
        ob.data.materials.append(fm)
        ob.data.transform(rot)
        ob.data.update()
    final = [o for o in bpy.context.scene.objects if o.name.startswith("guitar_")]
    _select(final)
    tris = 0
    for o in final:
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
    print(f"GAME triangles: {tris}, materials: {len(final)}")
    bpy.ops.export_scene.gltf(filepath=str(out / "guitar.glb"), export_format="GLB", use_selection=True,
                              export_yup=True, export_apply=True, export_image_format="AUTO")


def build_for_ref() -> None:
    """Hook for art/lib/blender/ref_check.py: build the full-detail guitar into the open scene."""
    build_guitar(hi=True)


def main() -> None:
    """CLI entry (args after `--`): build the guitar; flags --render, --preview, --export, --save, --out pick the output."""
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = Path(argv[argv.index("--out") + 1]) if "--out" in argv else Path("/tmp/guitar-test")
    views = argv[argv.index("--render") + 1].split(",") if "--render" in argv else []
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if "--preview" in argv:  # render an exported GLB with the same studio, to judge the baked result
        bpy.ops.import_scene.gltf(filepath=argv[argv.index("--preview") + 1])
        back = Matrix(((0, 0, 1, 0), (-1, 0, 0, 0), (0, -1, 0, 0), (0, 0, 0, 1)))  # inverse of the export rotation
        for o in bpy.context.scene.objects:
            if o.type == "MESH":
                o.data.transform(back)
                o.parent = None
                o.matrix_world = Matrix.Identity(4)
        setup_studio()
        for v in views:
            if "--quick" in argv:
                bpy.context.scene.render.resolution_x, bpy.context.scene.render.resolution_y = 640, 480
                bpy.context.scene.cycles.samples = 16
            loc, tg, lens, ortho = VIEWS[v]
            render_view("glb_" + v, loc, tg, lens, out, ortho)
        return
    if "--export" in argv:
        objs, _ = build_guitar(hi=False)
        export_game(out, objs)
        return
    objs, _ = build_guitar(hi=True)
    print("hi-res faces:", sum(len(o.data.polygons) for o in objs))
    if views:
        setup_studio()
        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib" / "blender"))
        if "--lookdev" in argv:  # procedural softbox world (chrome reflects bright panels, not black)
            import lookdev
            for o in [o for o in bpy.data.objects if o.type == "LIGHT"]:
                bpy.data.objects.remove(o)
            lookdev.studio(bpy.context.scene, argv[argv.index("--lookdev") + 1], ambient=0.15)  # dark clear coat: keep the veil low
        if "--tier" in argv:  # fast_preview tier: draft / review / final
            import fast_preview
            fast_preview.apply_fast_preview(bpy.context.scene, argv[argv.index("--tier") + 1])
        if "--alpha" in argv:  # transparent film: the alpha channel is the object mask for appearance.py
            bpy.context.scene.render.film_transparent = True
            for o in bpy.data.objects:  # the backdrop must not count as object: hide it from the camera only
                if o.type == "MESH" and any(m and m.name == "backdrop" for m in o.data.materials):
                    o.visible_camera = False
        for v in views:
            if "--quick" in argv:
                bpy.context.scene.render.resolution_x, bpy.context.scene.render.resolution_y = 640, 480
                bpy.context.scene.cycles.samples = 16
            loc, tg, lens, ortho = VIEWS[v]
            render_view(v, loc, tg, lens, out, ortho)
            if "--alpha" in argv:  # also save the body-finish-only mask (no pickguard, hardware or neck in front of it)
                import appearance
                import ref_match
                ref_match.save_image(out / f"{v}_bodymask.png",
                                     appearance.visible_mask(bpy.context.scene, [objs[0]]).astype("float32")[..., None].repeat(3, 2))
    if "--save" in argv:
        bpy.ops.wm.save_as_mainfile(filepath=str(out / "guitar_hi.blend"))


if __name__ == "__main__":
    main()
