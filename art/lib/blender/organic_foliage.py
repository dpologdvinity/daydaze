"""Leaves, ferns, grass and shrubs with 3D-curved leaves (Blender 5.3 bpy).

``make_foliage(seed, kind, lowpoly=False)`` returns one Object. Every leaf is
a small grid that is cupped across the width, folded at the midrib and bent
down along its length (flat quads read as cardboard), with a per-leaf ``tint``
color attribute so no two leaves share a color. The ``lowpoly`` variant keeps
the same silhouettes with 1-3 segments (<= 1.5k triangles, game-ready); it is
geometry-only, so it needs no alpha texture.

Kinds: ``leaf_cluster`` (leafy twig), ``fern``, ``grass_tuft``, ``shrub``.
The material fakes light transmission without emission: a Mix of Principled
and a yellow-green Translucent BSDF, plus midrib/side-vein bump from UVs.
"""

from __future__ import annotations

import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import bmesh
import bpy
from mathutils import Vector
from organic_nodes import (
    Color3,
    bm_to_object,
    bump_normal,
    map_range,
    math_node,
    mix,
    new_material,
    node,
    noise_tex,
    set_tint,
)

FOLIAGE_KINDS = ("leaf_cluster", "fern", "grass_tuft", "shrub")
# World up axis (+Z), used as the default leaf normal.
_Z = Vector((0.0, 0.0, 1.0))


def _uv_layer(bm: bmesh.types.BMesh) -> bmesh.types.BMLayerItem:
    """The shared ``UVMap`` layer (created once)."""
    return bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")


def add_leaf(
    bm: bmesh.types.BMesh,
    origin: Vector,
    fwd: Vector,
    up: Vector,
    length: float,
    width: float,
    tint: Color3,
    ns: int = 6,
    nv: int = 5,
    cup: float = 0.25,
    droop: float = 0.25,
    fold: float = 0.15,
    profile: str = "leaf",
    ripple: float = 0.0,
    lobes: int = 0,
) -> list[bmesh.types.BMFace]:
    """Add one curved leaf/blade/pinna and return its faces.

    ``fwd`` runs base to tip, ``up`` is roughly the leaf normal. ``cup`` bends
    the edges up (positive) across the width, ``fold`` creases the midrib,
    ``droop`` bends the tip toward -up along the length (fractions of width/length).
    ``profile``: ``leaf`` (ovate), ``blade`` (linear taper) or ``pinna`` (lobed).
    """
    f = fwd.normalized()
    r = f.cross(up).normalized()
    u = r.cross(f).normalized()
    uvl = _uv_layer(bm)
    grid: list[list[bmesh.types.BMVert]] = []
    for i in range(ns + 1):
        t = i / ns
        if profile == "blade":
            w = (1.0 - t) ** 0.85
        elif profile == "pinna":
            w = (1.0 - t) ** 0.55 * (0.62 + 0.38 * abs(math.sin(t * math.pi * max(lobes, 1))) if lobes else 1.0)
        else:
            w = math.sin(math.pi * min(t, 1.0) ** 0.75) ** 0.8 * (1.0 - 0.18 * t)
        w = max(w, 0.015) * width * 0.5
        row = []
        for j in range(nv):
            v = -1.0 + 2.0 * j / (nv - 1)
            z = cup * width * v * v * min(1.0, 3 * t) * 0.5 + fold * w * abs(v) - droop * length * t * t
            z += ripple * width * math.sin(t * 17.0 + v * 2.0) * abs(v)
            p = origin + f * (length * t * (1.0 - 0.1 * droop * t)) + r * (v * w) + u * z
            row.append(bm.verts.new(p))
        grid.append(row)
    faces = []
    for i in range(ns):
        for j in range(nv - 1):
            vs = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]]
            try:
                fc = bm.faces.new(vs)
            except ValueError:
                continue
            for lp, (ui, vj) in zip(fc.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)), strict=True):
                lp[uvl].uv = (vj / (nv - 1), ui / ns)  # u across, v along: texture x across the leaf
            faces.append(fc)
    set_tint(bm, faces, tint)
    return faces


def add_tube(bm: bmesh.types.BMesh, pts: list[Vector], radii: list[float], sides: int, tint: Color3) -> None:
    """Closed-ring tube along ``pts`` (twigs, stems, branches)."""
    uvl = _uv_layer(bm)
    rings: list[list[bmesh.types.BMVert]] = []
    for k, p in enumerate(pts):
        t = (pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]).normalized()
        a = t.cross(_Z if abs(t.z) < 0.9 else Vector((1, 0, 0))).normalized()
        b = t.cross(a)
        rings.append([bm.verts.new(p + (a * math.cos(s / sides * math.tau) + b * math.sin(s / sides * math.tau)) * radii[k]) for s in range(sides)])
    faces = []
    for k in range(len(pts) - 1):
        for s in range(sides):
            s2 = (s + 1) % sides
            fc = bm.faces.new([rings[k][s], rings[k][s2], rings[k + 1][s2], rings[k + 1][s]])
            for lp, (uu, vv) in zip(fc.loops, ((s, k), (s + 1, k), (s + 1, k + 1), (s, k + 1)), strict=True):
                lp[uvl].uv = (uu / sides, vv / max(len(pts) - 1, 1))
            faces.append(fc)
    set_tint(bm, faces, tint)


def _jitter(rng: random.Random, base: Color3, hue: float = 0.12, val: float = 0.25) -> Color3:
    """Per-leaf color variation: scale value and shift green/red balance."""
    v = 1.0 + rng.uniform(-val, val)
    h = rng.uniform(-hue, hue)
    return (max(base[0] * v * (1 + h * 1.4), 0.0), max(base[1] * v * (1 - h * 0.3), 0.0), max(base[2] * v * (1 - h), 0.0))


def _leaf_cluster(bm: bmesh.types.BMesh, rng: random.Random, low: bool) -> None:
    """A leafy twig: arching stem with alternating leaves, big at the middle."""
    n = 16 if low else 44
    stem_len = 0.55
    pts = [Vector((0.0, 0.0, 0.0)) + Vector((0.0, s * stem_len, 0.12 * math.sin(s * 2.0) * stem_len - 0.2 * s * s * stem_len)) for s in (k / 5 for k in range(6))]
    add_tube(bm, pts, [0.006 * (1 - 0.7 * k / 5) for k in range(6)], 3 if low else 5, (0.05, 0.035, 0.018))
    base = (0.045, 0.1, 0.018)
    for i in range(n):
        s = (i + 0.5) / n
        p = pts[min(int(s * 5), 4)].lerp(pts[min(int(s * 5) + 1, 5)], (s * 5) % 1.0)
        side = 1 if i % 2 == 0 else -1
        ang = rng.uniform(0.7, 1.15) * side
        fwd = Vector((math.sin(ang), math.cos(ang) * 0.7, rng.uniform(0.0, 0.25)))
        size = (0.06 + 0.07 * math.sin(math.pi * (0.1 + 0.9 * s))) * rng.uniform(0.8, 1.2)
        add_leaf(bm, p, fwd, _Z + Vector((rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), 0)), size * 2.2, size, _jitter(rng, base), ns=2 if low else 7, nv=3 if low else 5, cup=rng.uniform(0.15, 0.4), droop=rng.uniform(0.1, 0.4), fold=rng.uniform(0.1, 0.35), ripple=0.0 if low else 0.02)


def _fern(bm: bmesh.types.BMesh, rng: random.Random, low: bool) -> None:
    """A rosette of arching fronds, each with tapering lobed pinna pairs."""
    nfr = 7 if low else 11
    base = (0.04, 0.095, 0.02)
    for fi in range(nfr):
        az = (fi / nfr) * math.tau + rng.uniform(-0.25, 0.25)
        lift = rng.uniform(0.35, 1.0)
        length = rng.uniform(0.5, 0.8)
        out = Vector((math.cos(az), math.sin(az), 0.0))
        k = 6 if low else 14
        nrach = 8
        rach = []
        for q in range(nrach + 1):
            s = q / nrach
            rach.append(out * (length * s * math.cos(lift * 0.9)) + Vector((0, 0, length * s * math.sin(lift) - 0.55 * length * s * s)))
        add_tube(bm, rach, [0.004 * (1 - 0.8 * q / nrach) for q in range(nrach + 1)], 3, (0.05, 0.08, 0.02))
        frond_tint = _jitter(rng, base, 0.1, 0.18)
        for i in range(k):
            s = 0.12 + 0.86 * (i + 0.5) / k
            q = min(int(s * nrach), nrach - 1)
            p = rach[q].lerp(rach[q + 1], (s * nrach) % 1.0)
            tan = (rach[q + 1] - rach[q]).normalized()
            right = tan.cross(_Z).normalized()
            plen = length * 0.3 * (1 - s) ** 0.55 * min(1.0, s / 0.3 + 0.35)
            for side in (-1, 1):
                d = (right * side * 0.92 + tan * 0.55).normalized()
                add_leaf(bm, p, d, _Z, plen, plen * 0.32, _jitter(rng, frond_tint, 0.03, 0.08), ns=1 if low else 10, nv=3, cup=0.0, droop=0.3, fold=0.5, profile="pinna", lobes=0 if low else 6)


def _grass(bm: bmesh.types.BMesh, rng: random.Random, low: bool) -> None:
    """A tuft of tapering ribbon blades leaning outward, bases clumped."""
    n = 18 if low else 110
    base = (0.05, 0.1, 0.02)
    for _ in range(n):
        az = rng.uniform(0, math.tau)
        r0 = abs(rng.gauss(0, 0.012))
        o = Vector((math.cos(az) * r0, math.sin(az) * r0, 0))
        lean = rng.uniform(0.1, 0.75)
        d = Vector((math.cos(az) * math.sin(lean), math.sin(az) * math.sin(lean), math.cos(lean)))
        h = rng.uniform(0.14, 0.4)
        tint = _jitter(rng, base, 0.2, 0.3)
        if rng.random() < 0.18:  # dry straw blade
            tint = (0.16 * rng.uniform(0.7, 1.2), 0.12 * rng.uniform(0.7, 1.2), 0.03)
        add_leaf(bm, o, d, _Z, h, rng.uniform(0.009, 0.018), tint, ns=2 if low else 5, nv=2 if low else 3, cup=0.4, droop=rng.uniform(0.3, 0.9), fold=0.4, profile="blade")


def _shrub(bm: bmesh.types.BMesh, rng: random.Random, low: bool) -> None:
    """Woody stems radiating up with leafy side twigs."""
    nst = 5 if low else 9
    base = (0.05, 0.1, 0.02)
    for si in range(nst):
        az = si / nst * math.tau + rng.uniform(-0.3, 0.3)
        lean = rng.uniform(0.25, 0.7)
        h = rng.uniform(0.55, 0.85)
        pts = []
        for q in range(5):
            s = q / 4
            pts.append(Vector((math.cos(az) * lean * h * s * s, math.sin(az) * lean * h * s * s, h * s)))
        add_tube(bm, pts, [0.012 * (1 - 0.75 * q / 4) for q in range(5)], 3 if low else 5, (0.06, 0.04, 0.025))
        nl = 7 if low else 28
        for i in range(nl):
            s = 0.25 + 0.75 * i / nl
            q = min(int(s * 4), 3)
            p = pts[q].lerp(pts[q + 1], (s * 4) % 1.0)
            a = az + rng.uniform(-1.3, 1.3) + (math.pi if i % 2 else 0)
            fwd = Vector((math.cos(a), math.sin(a), rng.uniform(0.1, 0.8)))
            size = rng.uniform(0.07, 0.12) * (1.1 - 0.4 * s)
            add_leaf(bm, p, fwd, _Z, size * 2.3, size, _jitter(rng, base, 0.15, 0.3), ns=2 if low else 7, nv=3 if low else 5, cup=rng.uniform(0.2, 0.45), droop=rng.uniform(0.15, 0.5), fold=0.25, ripple=0.0 if low else 0.03)


_BUILDERS = {"leaf_cluster": _leaf_cluster, "fern": _fern, "grass_tuft": _grass, "shrub": _shrub}


def foliage_material(kind: str, seed: int = 0) -> bpy.types.Material:
    """Leaf shader: per-leaf tint, veins, tip dieback, faked translucency."""
    m, nt, bsdf = new_material(f"foliage_{kind}_{seed}")
    tint = node(nt, "ShaderNodeAttribute", attribute_name="tint", attribute_type="GEOMETRY")
    uv = node(nt, "ShaderNodeUVMap", uv_map="UVMap")
    sep = node(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(uv.outputs["UV"], sep.inputs["Vector"])
    across, along = sep.outputs["X"], sep.outputs["Y"]
    mid = math_node(nt, "SUBTRACT", 1.0, map_range(nt, math_node(nt, "ABSOLUTE", math_node(nt, "SUBTRACT", across, 0.5)), 0.0, 0.07))  # midrib band
    if kind == "grass_tuft":
        col = mix(nt, map_range(nt, along, 0.0, 1.0), mix(nt, 0.55, tint.outputs["Color"], (0.012, 0.02, 0.006), "MULTIPLY"), mix(nt, 0.4, tint.outputs["Color"], (0.35, 0.34, 0.1), "MULTIPLY"))
        side_v = math_node(nt, "MULTIPLY", mid, 0.3)
    else:
        # Side veins: diagonal sine bands from the midrib.
        veins = math_node(nt, "SINE", math_node(nt, "ADD", math_node(nt, "MULTIPLY", along, 38.0), math_node(nt, "MULTIPLY", math_node(nt, "ABSOLUTE", math_node(nt, "SUBTRACT", across, 0.5)), 26.0)))
        side_v = math_node(nt, "ADD", math_node(nt, "MULTIPLY", map_range(nt, veins, 0.6, 1.0), 0.45), math_node(nt, "MULTIPLY", mid, 0.9))
        col = mix(nt, math_node(nt, "MULTIPLY", side_v, 0.35), tint.outputs["Color"], (0.2, 0.26, 0.08), "MIX")
        # Edge/tip browning from noise, strongest toward the tip.
        geo_noise = noise_tex(nt, uv.outputs["UV"], 14.0, 3.0)
        dead = math_node(nt, "MULTIPLY", map_range(nt, geo_noise, 0.55, 0.75), map_range(nt, along, 0.55, 1.0, 0.2, 1.0))
        col = mix(nt, math_node(nt, "MULTIPLY", dead, 0.55), col, (0.15, 0.08, 0.02), "MIX")
    bsdf.inputs["Roughness"].default_value = 0.55
    bsdf.inputs["Specular IOR Level"].default_value = 0.35
    nt.links.new(col, bsdf.inputs["Base Color"])
    vein_n = bump_normal(nt, side_v, 0.5, 0.004)
    nt.links.new(vein_n, bsdf.inputs["Normal"])
    # Light transmission without emission: translucent lobe in leaf color.
    tr = node(nt, "ShaderNodeBsdfTranslucent")
    trc = mix(nt, 0.5, col, (0.45, 0.55, 0.08), "MIX")
    nt.links.new(trc, tr.inputs["Color"])
    ms = node(nt, "ShaderNodeMixShader")
    ms.inputs[0].default_value = 0.4
    nt.links.new(bsdf.outputs["BSDF"], ms.inputs[1])
    nt.links.new(tr.outputs["BSDF"], ms.inputs[2])
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    nt.links.new(ms.outputs["Shader"], out.inputs["Surface"])
    return m


def make_foliage(seed: int, kind: str = "fern", lowpoly: bool = False) -> bpy.types.Object:
    """Build one foliage Object at the origin (z up, base at z=0).

    Example: ``make_foliage(3, "fern")`` or ``make_foliage(3, "shrub", lowpoly=True)``.
    Kinds: leaf_cluster, fern, grass_tuft, shrub. lowpoly stays under 1.5k triangles.
    """
    if kind not in _BUILDERS:
        raise ValueError(f"unknown foliage kind {kind!r}; choose from {FOLIAGE_KINDS}")
    rng = random.Random(seed)
    bm = bmesh.new()
    _BUILDERS[kind](bm, rng, lowpoly)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    ob = bm_to_object(bm, f"{kind}_{seed}{'_low' if lowpoly else ''}", [foliage_material(kind, seed)], smooth=True, sharp_deg=None)
    return ob
