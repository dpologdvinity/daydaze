"""Running sneaker (generic low-profile trainer) built from a calibrated side profile, headless Blender 5.3.

Benchmark task #2 ("organic soft form"). No logos, brand names or stripes.

Decision (art/lib/blender/decide.py, 2026-12-02): `build: nothing suitable for 'sneaker shoe' (no CC0/CC-BY
models hit)` (it only searches Poly Haven and ambientCG), so the shoe is built.

Reference (measurement only, never committed): Wikimedia Commons "Altra trail running shoe, Lone Peak, side
view.jpg" (CC BY-SA 4.0), plus "2023 Adidas Yeezy 350 V2 EF2905 (1).jpg" (CC BY-SA 4.0) for the lace/knit
look. Calibration: heel-to-toe length of the traced outline = 290 mm (men's US 10); the traced height then
comes out at 114 mm (shoe incl. heel tab) which matches the ~110 mm brief, so the scale is cross-checked.

Method: the side outline (`ref_outline.json`, traced by hand from a gridded crop because
`ref_match.silhouette_mask` cannot separate a dark shoe from a dark gradient backdrop) gives three height
profiles along the length (outsole bottom, midsole top, upper top). A foot-plan half-width table gives the
width. Parts are lofts of super-ellipse cross-sections (numpy, no operators):
  sole (rubber + foam), upper (mesh + dark overlays, collar opening cut, solidified), tongue, insole, heel
  tab, eyelets, criss-cross laces with a bow, stitching dashes, collar piping and tread blocks.
`build(detail)` returns the object lists; detail "high" is for baking, "low" is the game mesh.

World: meters, +X toe, heel back at x = 0, +Z up, sole bottom at z = 0, centered on y = 0.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import bmesh
import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
# Traced landmarks in the reference photo's pixels (original orientation, toe left): toe tip x, heel back x, floor row y.
X_TOE_PX, X_HEEL_PX, Y_FLOOR_PX = 97.0, 1785.0, 835.0  # photo pixels (original orientation, toe left)
# Heel-to-toe length in meters (men's US 10); this fixes the photo scale S below.
LENGTH_M = 0.290
S = LENGTH_M / (X_HEEL_PX - X_TOE_PX)  # meters per photo pixel
Array = np.ndarray


def pm(px: float, py: float) -> tuple[float, float]:
    """Photo pixel (original orientation) to world (x, z) meters."""
    return (X_HEEL_PX - px) * S, (Y_FLOOR_PX - py) * S


# ------------------------------------------------------------------ profiles from the photo
def _chain(pts: list[tuple[float, float]]) -> tuple[Array, Array]:
    """Photo-pixel chain -> (x, z) meters sorted by ascending x (heel to toe) for np.interp."""
    w = np.array([pm(*p) for p in pts])
    o = np.argsort(w[:, 0])
    return w[o, 0], w[o, 1]


# Height profiles traced from the photo, each a (x, z) chain in meters: outsole bottom, midsole top and upper top.
BOTTOM = _chain([(100, 650), (110, 672), (140, 712), (155, 730), (190, 756), (255, 800), (400, 818), (600, 825), (900, 830), (1100, 825), (1300, 815), (1500, 798), (1550, 790), (1650, 793), (1700, 785), (1750, 770), (1785, 745)])
MID_TOP = _chain([(100, 592), (120, 590), (150, 605), (200, 615), (300, 626), (500, 640), (650, 647), (800, 652), (950, 635), (1100, 612), (1250, 622), (1400, 640), (1600, 632), (1700, 612), (1735, 625), (1785, 650)])
UPPER_TOP = _chain([(110, 592), (125, 560), (150, 520), (190, 495), (250, 482), (350, 482), (440, 462), (525, 450), (550, 430), (600, 400), (650, 385), (700, 360), (750, 345), (840, 285), (900, 238), (950, 208), (1000, 190), (1050, 180), (1100, 162), (1150, 143), (1190, 141), (1225, 152), (1250, 180), (1270, 215), (1300, 255), (1350, 305), (1390, 350), (1415, 367), (1450, 350), (1480, 300), (1525, 255), (1570, 222), (1600, 220), (1630, 235), (1660, 262), (1685, 300), (1693, 360), (1695, 405), (1705, 450), (1730, 480), (1735, 550), (1730, 600), (1735, 625)])
# Foot-plan half-width table: (x/L stations, half-width in meters).
PLAN = (np.array([0, 0.1, 0.2, 0.35, 0.5, 0.62, 0.72, 0.82, 0.9, 1.0]), np.array([33, 36, 36, 34, 38, 47, 53, 54, 50, 38]) * 1e-3)  # half-width (m) vs x/L

# Extent along x (m) of the collar opening, the tongue strip and the six eyelet pairs.
X_OPEN = (0.016, 0.093)  # collar opening along x (m)
X_TONGUE = (0.062, 0.195)  # tongue strip
EYELET_X = np.linspace(0.108, 0.186, 6)  # six eyelet pairs along the slanted throat


def prof(chain: tuple[Array, Array], x: Any) -> Any:
    """Interpolate a (xs, ys) profile chain at x."""
    return np.interp(x, chain[0], chain[1])


def half_width(x: Any, flare: float = 0.0) -> Any:
    """Foot-plan half-width (m): table times rounded heel and toe caps."""
    t = np.clip(np.asarray(x, dtype=float) / LENGTH_M, 0.0, 1.0)
    base = np.interp(t, *PLAN) + flare
    heel = np.sqrt(np.clip(1 - (1 - np.minimum(t / 0.07, 1)) ** 2, 0.0, 1.0))
    toe = np.sqrt(np.clip(1 - (1 - np.minimum((1 - t) / 0.16, 1)) ** 2, 0.0, 1.0))
    return np.maximum(base * heel * toe, 4e-4)


def sstep(a: float, b: float, x: Any) -> Any:
    """Smoothstep from 0 at a to 1 at b, clamped."""
    t = np.clip((np.asarray(x) - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def spacing(n: int, lo: float, hi: float) -> Array:
    """Cosine-spaced stations (dense at both ends, where the plan curves fastest)."""
    s = (1 - np.cos(np.linspace(0, math.pi, n))) / 2
    return lo + (hi - lo) * s


# ------------------------------------------------------------------ mesh helpers
def mesh_obj(name: str, verts: Array, faces: list[tuple[int, ...]], mats: list[bpy.types.Material], mat_idx: list[int] | None = None, smooth: bool = True) -> bpy.types.Object:
    """Create a mesh object from numpy verts and faces with materials, optional per-face slots and smooth shading."""
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts.tolist(), [], [tuple(int(i) for i in f) for f in faces])
    me.update()
    for m in mats:
        me.materials.append(m)
    if mat_idx is not None:
        me.polygons.foreach_set("material_index", mat_idx)
    me.polygons.foreach_set("use_smooth", [smooth] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def fix_outward(ob: bpy.types.Object, closed: bool = True) -> None:
    """Flip all faces if they point inward (loft winding depends on the section order)."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    if closed:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    else:
        bm.faces.ensure_lookup_table()
        centers = [f.calc_center_median() for f in bm.faces]
        c = sum(centers[1:], centers[0].copy()) / len(centers)
        score = sum(f.normal.dot(f.calc_center_median() - c) for f in bm.faces)
        if score < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()


def loft_faces(nx: int, nv: int, closed_v: bool, skip: set[tuple[int, int]] | None = None) -> tuple[list[tuple[int, ...]], list[tuple[int, int]]]:
    """Quad faces and (i, j) grid indices for an nx by nv grid of vertices; closed_v wraps the v direction."""
    faces, ij = [], []
    nvf = nv if closed_v else nv - 1
    for i in range(nx - 1):
        for j in range(nvf):
            if skip and (i, j) in skip:
                continue
            j2 = (j + 1) % nv
            faces.append((i * nv + j, (i + 1) * nv + j, (i + 1) * nv + j2, i * nv + j2))
            ij.append((i, j))
    return faces, ij


def sole_sections(xs: Array, n_ring: int, zb: Array, zt: Array, hw: Array, p: float = 5.0) -> Array:
    """Superelliptic ring sections (exponent p) along x between bottom zb and top zt with half-width hw."""
    th = np.linspace(0, 2 * math.pi, n_ring, endpoint=False)
    c, s = np.cos(th), np.sin(th)
    ey = hw[:, None] * (np.sign(c) * np.abs(c) ** (2 / p))[None, :]
    ez = ((zb + zt) / 2)[:, None] + ((zt - zb) / 2)[:, None] * (np.sign(s) * np.abs(s) ** (2 / p))[None, :]
    ex = np.repeat(xs[:, None], n_ring, axis=1)
    return np.stack([ex, ey, ez], axis=2)


def tube(path: Array, a: float, b: float, sides: int = 6, up: Array | None = None, close: bool = True) -> tuple[Array, list[tuple[int, ...]]]:
    """Elliptic tube (semi-axes a along the side vector, b along the up-ish vector) along a polyline."""
    path = np.asarray(path, dtype=float)
    up = np.array([0.0, 0.0, 1.0]) if up is None else up
    t = np.gradient(path, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
    n1 = np.cross(t, up)
    bad = np.linalg.norm(n1, axis=1) < 1e-6
    n1[bad] = np.array([0.0, 1.0, 0.0])
    n1 /= np.linalg.norm(n1, axis=1, keepdims=True)
    n2 = np.cross(n1, t)
    th = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    v = path[:, None, :] + a * np.cos(th)[None, :, None] * n1[:, None, :] + b * np.sin(th)[None, :, None] * n2[:, None, :]
    verts = v.reshape(-1, 3)
    faces, _ = loft_faces(len(path), sides, True)
    if close:  # fan caps
        k = len(verts)
        verts = np.vstack([verts, path[0], path[-1]])
        faces += [(k, (j + 1) % sides, j) for j in range(sides)]
        e = (len(path) - 1) * sides
        faces += [(k + 1, e + j, e + (j + 1) % sides) for j in range(sides)]
    return verts, faces


def merge(parts: list[tuple[Array, list[tuple[int, ...]]]]) -> tuple[Array, list[tuple[int, ...]]]:
    """Concatenate (verts, faces) parts into one, offsetting face indices."""
    vs, fs, off = [], [], 0
    for v, f in parts:
        vs.append(v)
        fs += [tuple(i + off for i in face) for face in f]
        off += len(v)
    return np.vstack(vs), fs


def apply_modifiers(ob: bpy.types.Object) -> None:
    """Bake an object's modifier stack into its mesh."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)


# ------------------------------------------------------------------ materials (all Principled; they bake)
def _mat(name: str, base: tuple[float, float, float], rough: float, **kw: float) -> tuple[bpy.types.Material, Any, Any]:
    """New Principled material; returns (material, node tree, BSDF) with extra inputs set from kw."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*base, 1)
    b.inputs["Roughness"].default_value = rough
    for k, v in kw.items():
        b.inputs[k.replace("_", " ")].default_value = v
    return m, nt, b


def _node(nt: Any, kind: str, **props: Any) -> Any:
    """Add a shader node of kind and set properties from props."""
    n = nt.nodes.new(kind)
    for k, v in props.items():
        setattr(n, k, v)
    return n


def _bumped(nt: Any, bsdf: Any, height: Any, strength: float, dist: float) -> None:
    """Wire a Bump node from height into the BSDF normal."""
    bp = _node(nt, "ShaderNodeBump")
    bp.inputs["Strength"].default_value = strength
    bp.inputs["Distance"].default_value = dist
    nt.links.new(height, bp.inputs["Height"])
    nt.links.new(bp.outputs["Normal"], bsdf.inputs["Normal"])


def _ramp(nt: Any, fac: Any, stops: list[tuple[float, tuple[float, float, float]]]) -> Any:
    """Color ramp driven by fac; stops are (position, rgb) pairs."""
    r = _node(nt, "ShaderNodeValToRGB")
    el = r.color_ramp.elements
    el[0].position, el[0].color = stops[0][0], (*stops[0][1], 1)
    el[1].position, el[1].color = stops[-1][0], (*stops[-1][1], 1)
    for pos, col in stops[1:-1]:
        e = el.new(pos)
        e.color = (*col, 1)
    nt.links.new(fac, r.inputs["Fac"])
    return r


def _objcoord(nt: Any) -> Any:
    """Object-space texture coordinate output (texture sticks to the mesh)."""
    return _node(nt, "ShaderNodeTexCoord").outputs["Object"]


def mat_mesh(color: tuple[float, float, float]) -> bpy.types.Material:
    """Perforated engineered mesh: hex-ish dot lattice (voronoi) over a fine weave, with a tonal mottle."""
    m, nt, b = _mat("mesh_upper", color, 0.72, Sheen_Weight=0.5, Sheen_Roughness=0.5)
    co = _objcoord(nt)
    vor = _node(nt, "ShaderNodeTexVoronoi", feature="F1", distance="EUCLIDEAN")
    vor.inputs["Scale"].default_value = 300.0
    vor.inputs["Randomness"].default_value = 0.15
    nt.links.new(co, vor.inputs["Vector"])
    dots = _node(nt, "ShaderNodeMapRange")
    dots.inputs["From Min"].default_value, dots.inputs["From Max"].default_value = 0.22, 0.42
    nt.links.new(vor.outputs["Distance"], dots.inputs["Value"])
    wv = _node(nt, "ShaderNodeTexWave", wave_type="BANDS", bands_direction="DIAGONAL")
    wv.inputs["Scale"].default_value, wv.inputs["Distortion"].default_value = 900.0, 1.0
    nt.links.new(co, wv.inputs["Vector"])
    nz = _node(nt, "ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 90.0
    nt.links.new(co, nz.inputs["Vector"])
    tone = _ramp(nt, nz.outputs["Fac"], [(0.35, tuple(c * 0.94 for c in color)), (0.65, tuple(min(1, c * 1.05) for c in color))])
    hole = _node(nt, "ShaderNodeMix", data_type="RGBA", blend_type="MULTIPLY")
    hole.inputs["Factor"].default_value = 0.75
    nt.links.new(tone.outputs["Color"], hole.inputs["A"])
    dk = _ramp(nt, dots.outputs["Result"], [(0.0, (0.10, 0.095, 0.095)), (1.0, (1, 1, 1))])
    nt.links.new(dk.outputs["Color"], hole.inputs["B"])
    nt.links.new(hole.outputs["Result"], b.inputs["Base Color"])
    mix = _node(nt, "ShaderNodeMath", operation="ADD")
    nt.links.new(dots.outputs["Result"], mix.inputs[0])
    wmul = _node(nt, "ShaderNodeMath", operation="MULTIPLY")
    wmul.inputs[1].default_value = 0.0
    nt.links.new(wv.outputs["Fac"], wmul.inputs[0])
    nt.links.new(wmul.outputs[0], mix.inputs[1])
    _bumped(nt, b, mix.outputs[0], 1.6, 0.0010)
    return m


def mat_dark(color: tuple[float, float, float]) -> bpy.types.Material:
    """Dark coated ripstop overlay (toe cap, heel counter, diagonal band): diamond ribs, satin."""
    m, nt, b = _mat("dark_overlay", color, 0.5, Specular_IOR_Level=0.6)
    co = _objcoord(nt)
    wv = _node(nt, "ShaderNodeTexWave", wave_type="BANDS", bands_direction="DIAGONAL")
    wv.inputs["Scale"].default_value, wv.inputs["Distortion"].default_value = 700.0, 0.5
    nt.links.new(co, wv.inputs["Vector"])
    wv2 = _node(nt, "ShaderNodeTexWave", wave_type="BANDS", bands_direction="DIAGONAL")
    wv2.inputs["Scale"].default_value = 700.0
    sw = _node(nt, "ShaderNodeMapping")
    sw.inputs["Scale"].default_value = (1, -1, 1)
    nt.links.new(co, sw.inputs["Vector"])
    nt.links.new(sw.outputs["Vector"], wv2.inputs["Vector"])
    add = _node(nt, "ShaderNodeMath", operation="MULTIPLY")
    nt.links.new(wv.outputs["Fac"], add.inputs[0])
    nt.links.new(wv2.outputs["Fac"], add.inputs[1])
    tone = _ramp(nt, add.outputs[0], [(0.0, tuple(c * 0.5 for c in color)), (1.0, tuple(c * 6.0 for c in color))])
    nt.links.new(tone.outputs["Color"], b.inputs["Base Color"])
    _bumped(nt, b, add.outputs[0], 1.5, 0.0007)
    return m


def mat_lining(color: tuple[float, float, float]) -> bpy.types.Material:
    """Soft grey knit lining for the collar interior and insole."""
    m, nt, b = _mat("lining", color, 0.92, Sheen_Weight=0.6)
    co = _objcoord(nt)
    vor = _node(nt, "ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 700.0
    nt.links.new(co, vor.inputs["Vector"])
    tone = _ramp(nt, vor.outputs["Distance"], [(0.0, tuple(c * 0.8 for c in color)), (0.6, color)])
    nt.links.new(tone.outputs["Color"], b.inputs["Base Color"])
    _bumped(nt, b, vor.outputs["Distance"], 0.5, 0.0004)
    return m


def mat_foam(color: tuple[float, float, float]) -> bpy.types.Material:
    """EVA midsole: semi-gloss, fine hex-dimple texture, slight warm tone variation."""
    m, nt, b = _mat("midsole_foam", color, 0.30, Specular_IOR_Level=0.5, Subsurface_Weight=0.08)
    co = _objcoord(nt)
    vor = _node(nt, "ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 420.0
    vor.inputs["Randomness"].default_value = 0.2
    nt.links.new(co, vor.inputs["Vector"])
    nz = _node(nt, "ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 60.0
    nt.links.new(co, nz.inputs["Vector"])
    tone = _ramp(nt, nz.outputs["Fac"], [(0.35, tuple(c * 0.93 for c in color)), (0.65, color)])
    nt.links.new(tone.outputs["Color"], b.inputs["Base Color"])
    mp = _node(nt, "ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (30.0, 30.0, 220.0)  # stretched along Z: horizontal foam creases
    nt.links.new(co, mp.inputs["Vector"])
    cr = _node(nt, "ShaderNodeTexNoise")
    cr.inputs["Scale"].default_value, cr.inputs["Detail"].default_value = 1.0, 6.0
    nt.links.new(mp.outputs["Vector"], cr.inputs["Vector"])
    tot = _node(nt, "ShaderNodeMath", operation="MULTIPLY_ADD")
    tot.inputs[1].default_value = 1.2
    nt.links.new(cr.outputs["Fac"], tot.inputs[0])
    nt.links.new(vor.outputs["Distance"], tot.inputs[2])
    _bumped(nt, b, tot.outputs[0], 0.8, 0.0007)
    return m


def mat_rubber(color: tuple[float, float, float]) -> bpy.types.Material:
    """Outsole rubber: horizontal sidewall ribs (wave along z), fine grain, matte."""
    m, nt, b = _mat("outsole_rubber", color, 0.78)
    co = _objcoord(nt)
    sep = _node(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(co, sep.inputs["Vector"])
    sine = _node(nt, "ShaderNodeMath", operation="SINE")
    mul = _node(nt, "ShaderNodeMath", operation="MULTIPLY")
    mul.inputs[1].default_value = 2 * math.pi / 0.0021  # 2.1 mm rib pitch
    nt.links.new(sep.outputs["Z"], mul.inputs[0])
    nt.links.new(mul.outputs[0], sine.inputs[0])
    nz = _node(nt, "ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 900.0
    nt.links.new(co, nz.inputs["Vector"])
    tone = _ramp(nt, nz.outputs["Fac"], [(0.35, tuple(c * 0.78 for c in color)), (0.65, tuple(min(1, c * 1.12) for c in color))])
    rib = _node(nt, "ShaderNodeMath", operation="MULTIPLY_ADD")
    rib.inputs[1].default_value, rib.inputs[2].default_value = 0.5, 0.5
    nt.links.new(sine.outputs[0], rib.inputs[0])
    shade = _node(nt, "ShaderNodeMix", data_type="RGBA", blend_type="MULTIPLY")
    shade.inputs["Factor"].default_value = 0.6
    nt.links.new(tone.outputs["Color"], shade.inputs["A"])
    rr = _ramp(nt, rib.outputs[0], [(0.0, (0.55, 0.55, 0.55)), (1.0, (1, 1, 1))])
    nt.links.new(rr.outputs["Color"], shade.inputs["B"])
    nt.links.new(shade.outputs["Result"], b.inputs["Base Color"])
    tot = _node(nt, "ShaderNodeMath", operation="ADD")
    nt.links.new(rib.outputs[0], tot.inputs[0])
    nt.links.new(nz.outputs["Fac"], tot.inputs[1])
    _bumped(nt, b, tot.outputs[0], 0.7, 0.0008)
    return m


def mat_lace(color: tuple[float, float, float]) -> bpy.types.Material:
    """Flat woven lace: fine cross-ribs, sheen."""
    m, nt, b = _mat("lace", color, 0.7, Sheen_Weight=0.8, Sheen_Roughness=0.35)
    co = _objcoord(nt)
    wv = _node(nt, "ShaderNodeTexWave", wave_type="BANDS", bands_direction="DIAGONAL")
    wv.inputs["Scale"].default_value, wv.inputs["Distortion"].default_value = 1400.0, 0.8
    nt.links.new(co, wv.inputs["Vector"])
    tone = _ramp(nt, wv.outputs["Fac"], [(0.0, tuple(c * 0.7 for c in color)), (1.0, tuple(min(1, c * 1.2) for c in color))])
    nt.links.new(tone.outputs["Color"], b.inputs["Base Color"])
    _bumped(nt, b, wv.outputs["Fac"], 0.15, 0.0003)
    return m


def mat_thread(color: tuple[float, float, float]) -> bpy.types.Material:
    """Stitch thread material of the given linear color."""
    m, _, _ = _mat("stitch_thread", color, 0.6)
    return m


# ------------------------------------------------------------------ the shoe
class Palette:
    """Linear RGB palette for the materials, tuned against the reference photo."""
    mesh = (0.115, 0.098, 0.086)  # linear RGB of the photo's taupe mesh (tuned with appearance.py)
    dark = (0.003, 0.0035, 0.0045)
    lining = (0.33, 0.35, 0.37)
    foam = (0.80, 0.79, 0.76)
    rubber = (0.10, 0.104, 0.104)
    lace = (0.08, 0.07, 0.065)
    thread = (0.30, 0.29, 0.27)


def build(detail: str = "high") -> dict[str, list[bpy.types.Object]]:
    """Create the sneaker parts. detail: 'high' (bake source, with stitching/tread/eyelets) or 'low' (game mesh)."""
    hi = detail == "high"
    nx = 180 if hi else 40
    nring = 72 if hi else 24
    nv = 120 if hi else 18  # upper section segments (multiple of 6: the collar cut lands on columns)
    m_mesh, m_dark, m_lin = mat_mesh(Palette.mesh), mat_dark(Palette.dark), mat_lining(Palette.lining)
    m_foam, m_rub, m_lace, m_thr = mat_foam(Palette.foam), mat_rubber(Palette.rubber), mat_lace(Palette.lace), mat_thread(Palette.thread)
    out: dict[str, list[bpy.types.Object]] = {"parts": []}

    # ---- sole: one loft, foam above ~62% of the local height, rubber below
    xs = spacing(nx, 0.0, LENGTH_M)
    zb, zt = prof(BOTTOM, xs), prof(MID_TOP, xs)
    zb = np.minimum(zb, zt - 0.004)
    sec = sole_sections(xs, nring, zb, zt, half_width(xs, 0.002))
    faces, ij = loft_faces(nx, nring, True)
    split = zb + 0.62 * (zt - zb)
    zc = np.array([sec[i, j, 2] for i, j in ij])
    zs = np.array([split[i] for i, _ in ij])
    idx = [0 if z > s else 1 for z, s in zip(zc, zs)]
    sole = mesh_obj("sole", sec.reshape(-1, 3), faces, [m_foam, m_rub], idx)
    fix_outward(sole)
    out["parts"].append(sole)

    # ---- upper
    nxu = 330 if hi else nx
    xu = spacing(nxu, 0.0, LENGTH_M)
    hwu = half_width(xu, -0.001)
    z0 = prof(MID_TOP, xu) - 0.003
    top = prof(UPPER_TOP, xu)
    tongue_lift = 0.009 * sstep(0.055, 0.075, xu) * (1 - sstep(0.19, 0.205, xu))
    H = np.maximum(top - tongue_lift - z0, 0.0008)
    p = 2.6
    # section angles are denser near the sole, where z changes fastest with the angle (material zones stay smooth)
    sv_ = np.linspace(0, 1, nv + 1)
    t = math.pi * (sv_ - 0.7 * np.sin(2 * math.pi * sv_) / (2 * math.pi))
    c, s = np.cos(t), np.sin(t)
    j0, j1 = nv // 3, nv - nv // 3
    f_open = float(np.abs(s[j0]) ** (2 / p))  # section height at the cut edge relative to the apex
    in_open = sstep(X_OPEN[0] - 0.004, X_OPEN[0], xu) * (1 - sstep(X_OPEN[1], X_OPEN[1] + 0.004, xu))
    H = H / (1 - in_open + in_open * f_open)
    uy = hwu[:, None] * (np.sign(c) * np.abs(c) ** (2 / p))[None, :]
    uz = z0[:, None] + H[:, None] * (np.abs(s) ** (2 / p))[None, :]
    usec = np.stack([np.repeat(xu[:, None], nv + 1, axis=1), uy, uz], axis=2)
    skip: set[tuple[int, int]] = set()
    for i in range(nxu - 1):
        xm = 0.5 * (xu[i] + xu[i + 1])
        if X_OPEN[0] <= xm <= X_OPEN[1]:
            skip |= {(i, j) for j in range(j0, j1)}
    ufaces, uij = loft_faces(nxu, nv + 1, False, skip)
    # material zones by photo position (x,z -> photo px)
    umat: list[int] = []
    for i, j in uij:
        x = 0.25 * (usec[i, j, 0] + usec[i + 1, j, 0] + usec[i, j + 1, 0] + usec[i + 1, j + 1, 0])
        z = 0.25 * (usec[i, j, 2] + usec[i + 1, j, 2] + usec[i, j + 1, 2] + usec[i + 1, j + 1, 2])
        px, py = X_HEEL_PX - x / S, Y_FLOOR_PX - z / S
        ya = 330 + (1690 - px) * 0.40
        dark = (px < 340 + (py - 482) * 0.55) or (px > 1050 and ya < py < ya + 75) or (px > 1480 and py > 400)
        umat.append(1 if dark else 0)
    upper = mesh_obj("upper", usec.reshape(-1, 3), ufaces, [m_mesh, m_dark, m_lin, m_lin], umat)
    fix_outward(upper, closed=False)
    sol = upper.modifiers.new("shell", "SOLIDIFY")
    sol.thickness, sol.offset = -0.0035, 1.0
    sol.material_offset = 2
    sol.use_even_offset = True
    apply_modifiers(upper)
    out["parts"].append(upper)

    # ---- insole (dark lining slab visible through the collar opening)
    xi = spacing(24 if hi else 10, 0.010, 0.112)
    isec = sole_sections(xi, 16, prof(MID_TOP, xi) + 0.0008, prof(MID_TOP, xi) + 0.0030, half_width(xi, -0.005))
    f2, _ = loft_faces(len(xi), 16, True)
    ins = mesh_obj("insole", isec.reshape(-1, 3), f2, [m_lin])
    fix_outward(ins)
    out["parts"].append(ins)

    def upper_z(x: Any, y: Any) -> Any:
        k = np.interp(x, xu, np.arange(len(xu)))
        i = np.clip(np.floor(k).astype(int), 0, len(xu) - 2)
        fr = k - i
        hw = hwu[i] * (1 - fr) + hwu[i + 1] * fr
        zz = z0[i] * (1 - fr) + z0[i + 1] * fr
        hh = H[i] * (1 - fr) + H[i + 1] * fr
        return zz + hh * np.clip(1 - (np.abs(y) / hw) ** p, 0, 1) ** (1 / p)

    # ---- tongue (padded strip standing 5 mm proud of the throat, rounded ends)
    xt = spacing(36 if hi else 14, *X_TONGUE)
    tw = 0.0175 * np.sqrt(np.clip(1 - (2 * (xt - sum(X_TONGUE) / 2) / (X_TONGUE[1] - X_TONGUE[0])) ** 8, 0.02, 1))
    tz = prof(UPPER_TOP, xt)
    th = np.linspace(0, math.pi, 10 if hi else 7)
    ty = tw[:, None] * np.cos(th)[None, :]
    tzz = (tz - 0.014)[:, None] + 0.014 * np.sin(th)[None, :] ** 0.6
    tsec = np.stack([np.repeat(xt[:, None], len(th), axis=1), ty, tzz], axis=2)
    tf, _ = loft_faces(len(xt), len(th), False)
    tong = mesh_obj("tongue", tsec.reshape(-1, 3), tf, [m_mesh])
    fix_outward(tong, closed=False)
    ts = tong.modifiers.new("pad", "SOLIDIFY")
    ts.thickness, ts.offset = -0.002, 1.0
    apply_modifiers(tong)
    out["parts"].append(tong)

    # ---- heel pull tab (flat webbing loop)
    cx_, cz_ = pm(1686, 228)
    ang = np.radians(np.linspace(205, -30, 40 if hi else 20))
    tab = np.array([(cx_ + 38 * S * math.cos(q), 0.0, cz_ + 58 * S * math.sin(q)) for q in ang])
    tv, tfc = tube(tab, 0.0016, 0.0075, 10 if hi else 8, up=np.array([0.0, 1.0, 0.0]))
    tabo = mesh_obj("tab", tv, tfc, [m_lace])
    fix_outward(tabo)
    out["parts"].append(tabo)

    # ---- eyelets + laces
    ey_y = 0.0165
    for sgn in (-1, 1):
        for x in EYELET_X:
            y = sgn * ey_y
            z = float(upper_z(x, y)) + 0.0004
            r = 0.0026 if hi else 0.0
            if hi:
                ph = np.linspace(0, 2 * math.pi, 14, endpoint=False)
                ring = np.array([(x + r * math.cos(a_) * 1.15, y + r * math.sin(a_) * 0.8, z) for a_ in ph])
                rv, rf = tube(np.vstack([ring, ring[:1]]), 0.0008, 0.0008, 5, close=False)
                eo = mesh_obj("eyelet", rv, rf, [m_dark])
                fix_outward(eo)
                out["parts"].append(eo)

    def lace_z(x: float, yy: float) -> float:
        zt_ = float(prof(UPPER_TOP, x))  # tongue top
        edge = float(upper_z(x, ey_y)) + 0.0017
        w = float(sstep(0.010, 0.0165, abs(yy)))
        return (1 - w) * (zt_ + 0.0013) + w * edge

    ns = 16 if hi else 9
    lace_parts: list[tuple[Array, list[tuple[int, ...]]]] = []
    for k in range(len(EYELET_X) - 1):
        for sgn in (1, -1):
            xa, xb = EYELET_X[k], EYELET_X[k + 1]
            ss = np.linspace(0, 1, ns)
            xx = xa + (xb - xa) * ss
            yy = sgn * ey_y * np.cos(math.pi * ss)
            pts = np.array([(x_, y_, lace_z(x_, y_)) for x_, y_ in zip(xx, yy)])
            lace_parts.append(tube(pts, 0.0021, 0.0009, 8 if hi else 6, close=False))
    # first row: straight across the bottom pair
    bot = np.array([(EYELET_X[0], y_, lace_z(EYELET_X[0], y_)) for y_ in np.linspace(-ey_y, ey_y, 8 if hi else 5)])
    lace_parts.append(tube(bot, 0.0021, 0.0009, 8 if hi else 6, close=False))
    # bow at the top pair: two loops + two tails
    xt0 = EYELET_X[-1]
    base = np.array([xt0 + 0.002, 0.0, lace_z(xt0, 0.0) + 0.002])
    for sgn in (-1, 1):
        q = np.linspace(0, 2 * math.pi, 28 if hi else 16)
        loop = np.array([base + np.array([0.003 + 0.006 * math.sin(k), sgn * (0.011 - 0.011 * math.cos(k)), 0.009 * math.sin(k) + 0.002]) for k in q])
        lace_parts.append(tube(loop, 0.0021, 0.0009, 8 if hi else 6, close=False))
        tail = np.array([base + np.array([0.003 + 0.020 * u, sgn * (0.002 + 0.012 * u), -0.0015 - 0.016 * u * u]) for u in np.linspace(0, 1, 9 if hi else 5)])
        lace_parts.append(tube(tail, 0.0024, 0.0009, 8 if hi else 6, close=True))
    lv, lf = merge(lace_parts)
    laces = mesh_obj("laces", lv, lf, [m_lace])
    fix_outward(laces)
    out["parts"].append(laces)

    # ---- high-only micro detail: collar piping, stitching dashes, tread blocks
    if hi:
        # piping along the collar rim: boundary columns j0 and j1 over the opening, joined across the front
        rimL = np.array([usec[i, j0] for i in range(nxu) if X_OPEN[0] <= xu[i] <= X_OPEN[1]])
        rimR = np.array([usec[i, j1] for i in range(nxu) if X_OPEN[0] <= xu[i] <= X_OPEN[1]])
        rim = np.vstack([rimL, rimR[::-1], rimL[:1]])
        rim[:, 2] += 0.0006
        pv, pf = tube(rim, 0.0022, 0.0022, 8, close=False)
        pipe = mesh_obj("piping", pv, pf, [m_lin])
        fix_outward(pipe)
        out["parts"].append(pipe)
        dashes: list[tuple[Array, list[tuple[int, ...]]]] = []

        def stitch_line(pts: Array, step: float = 0.0034, ln: float = 0.0022) -> None:
            seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
            cum = np.concatenate([[0], np.cumsum(seg)])
            for d in np.arange(0, cum[-1] - ln, step):
                a_pts = np.array([np.interp([d + q * ln for q in (0, 0.5, 1)], cum, pts[:, k]) for k in range(3)]).T
                dashes.append(tube(a_pts, 0.00045, 0.00045, 5, close=True))

        for jv in (6, nv - 6):  # lines just above the midsole on both sides
            line = np.array([usec[i, jv] for i in range(nxu)])
            line = line[(line[:, 0] > 0.012) & (line[:, 0] < 0.275)]
            line[:, 1] *= 1.0035
            stitch_line(line)
        for jv in (j0 - 1, j1 + 1):  # beside the collar piping
            line = np.array([usec[i, jv] for i in range(nxu) if X_OPEN[0] - 0.01 <= xu[i] <= X_OPEN[1] + 0.012])
            line[:, 2] += 0.0004
            stitch_line(line)
        for sgn in (-1, 1):  # toe-cap seam on each side
            seam = []
            for jv in range(2, nv - 1):
                zz = usec[:, jv, 2]
                pxs = X_HEEL_PX - xu / S
                pys = Y_FLOOR_PX - zz / S
                cond = pxs - (340 + (pys - 482) * 0.55)
                ii = int(np.argmin(np.abs(cond)))
                seam.append(usec[ii, jv])
            sm = np.array(seam)
            if sgn == 1:
                stitch_line(sm)
        sv, sf = merge(dashes)
        st = mesh_obj("stitching", sv, sf, [m_thr])
        fix_outward(st)
        out["parts"].append(st)
        # sidewall lugs (rubber wedges) on both sides
        lugs: list[tuple[Array, list[tuple[int, ...]]]] = []
        for xl in (0.035, 0.075, 0.12, 0.17, 0.215, 0.255):
            hwl = float(half_width(xl, 0.002))
            zb_, zt_ = float(prof(BOTTOM, xl)), float(prof(MID_TOP, xl))
            for sg in (-1, 1):
                zz = np.linspace(zb_ + 0.001, zb_ + 0.62 * (zt_ - zb_) - 0.001, 8)
                path = np.array([(xl + 0.005 * (k / 7), sg * (hwl + 0.0002 + 0.0003 * (1 - k / 7)), z_) for k, z_ in enumerate(zz)])
                lugs.append(tube(path, 0.0007, 0.0050, 8, up=np.array([1.0, 0.0, 0.0])))
        lv_, lf_ = merge(lugs)
        lug_o = mesh_obj("lugs", lv_, lf_, [m_rub])
        fix_outward(lug_o)
        out["parts"].append(lug_o)
        # tread blocks on the outsole bottom
        blocks: list[tuple[Array, list[tuple[int, ...]]]] = []
        for xb in np.arange(0.014, 0.275, 0.018):
            hwb = float(half_width(xb)) - 0.006
            zbb = float(prof(BOTTOM, xb))
            for yy in (-0.5, 0.5):
                yc = yy * hwb
                bv, bf = tube(np.array([(xb, yc + dy, zbb - 0.0008) for dy in np.linspace(-0.45 * hwb, 0.45 * hwb, 5)]), 0.0050, 0.0016, 6, up=np.array([1.0, 0.0, 0.0]))
                blocks.append((bv, bf))
        bv2, bf2 = merge(blocks)
        out["parts"].append(mesh_obj("tread", bv2, bf2, [m_rub]))
        fix_outward(out["parts"][-1])
    return out


def clear() -> None:
    """Remove every object, mesh and material from the scene."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for blocks in (bpy.data.meshes, bpy.data.materials):
        for b in list(blocks):
            blocks.remove(b)


def outline_world() -> Array:
    """Traced outline polygon in world meters (x, z), CCW, for the silhouette reference mask."""
    pts = json.loads((HERE / "ref_outline.json").read_text())
    w = np.array([pm(px, py) for px, py in pts])
    area = 0.5 * np.sum(w[:, 0] * np.roll(w[:, 1], -1) - np.roll(w[:, 0], -1) * w[:, 1])
    return w if area > 0 else w[::-1]


if __name__ == "__main__":
    import sys

    clear()
    d = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "low"
    parts = build(d)["parts"]
    tris = sum(len(o.data.polygons) for o in parts)
    print(f"{d}: {len(parts)} parts, ~{tris} polys")
