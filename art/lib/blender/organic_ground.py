"""Terrain patch with a believable forest floor and worn trail (Blender 5.3 bpy).

``make_ground_patch(seed, size_m, kind, path=True)`` returns the ground Object.
Heights come from one analytic function (undulation, hummocks, a path cut with
a worn berm), so scattered details sit exactly on the surface. Mask colors
(path, wet, grass, litter) are baked into a ``mask`` vertex attribute and
drive a fully procedural material: loam, ochre dirt (brown, never gray),
a leaf-cell litter pattern, grass, wet darkening with low roughness, pebble
speckle. Real geometry is added on top: leaves (3D-curved), pebbles, twigs,
and a grass fringe along the trail border; these are joined meshes parented to
the ground. The material is NOT a single tiled photo.

Kinds: ``forest_floor``, ``leaf_litter``, ``grass``, ``dirt``.
"""

from __future__ import annotations

import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import bmesh
import bpy
import numpy as np
from mathutils import Vector, noise
from organic_foliage import _jitter, add_leaf, add_tube, _grass
from organic_nodes import (
    bm_to_object,
    box_uv,
    bump,
    map_range,
    math_node,
    mix,
    new_material,
    node,
    noise_tex,
    ramp,
    voronoi,
)
from organic_rock import rock_material
from organic_scan import grade, scan_available, scan_inputs

GROUND_KINDS = ("forest_floor", "leaf_litter", "grass", "dirt")
_Z = Vector((0.0, 0.0, 1.0))  # world up, the default leaf normal
# Per-kind recipe: litter / grass are 0..1 cover weights; leaves_m2, pebbles_m2, twigs_m2 are
# scatter densities per square meter (capped in ``_scatter``).
_KIND = {
    "forest_floor": dict(litter=0.75, grass=0.12, leaves_m2=18, pebbles_m2=2.0, twigs_m2=0.8),
    "leaf_litter": dict(litter=1.0, grass=0.0, leaves_m2=60, pebbles_m2=1.0, twigs_m2=1.0),
    "grass": dict(litter=0.1, grass=1.0, leaves_m2=6, pebbles_m2=0.5, twigs_m2=0.2),
    "dirt": dict(litter=0.2, grass=0.0, leaves_m2=8, pebbles_m2=5.0, twigs_m2=0.3),
}


def _smooth(a: np.ndarray, lo: float, hi: float) -> np.ndarray:
    """Vectorized smoothstep."""
    t = np.clip((a - lo) / (hi - lo), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def _trail(size: float, rng: random.Random) -> np.ndarray:
    """Polyline (N,2) of the trail centerline: enters at -y, turns at about 55%."""
    turn = rng.choice((-1, 1)) * math.radians(rng.uniform(35, 70))
    pts = []
    x, y = 0.0, 0.0
    n = int(size * 1.6 / 0.25)
    for i in range(n):
        t = i / n
        hd0 = math.pi / 2 + turn * float(_smooth(np.array(t), 0.4, 0.75)) + 0.15 * math.sin(t * 9.0 + rng.random() * 6)
        x += math.cos(hd0) * 0.25
        y += math.sin(hd0) * 0.25
        pts.append((x, y))
    a = np.array(pts)
    a -= a[len(a) // 2]  # corner region near the patch center
    return a


class _Field:
    """Height + mask evaluator shared by the mesh and the scatter."""

    def __init__(self, seed: int, size: float, kind: str, path: bool, width: float) -> None:
        """Store the patch settings and the trail polyline; amp is the undulation height in meters (about 0.9% of size)."""
        self.seed, self.size, self.kind, self.path_on, self.width = seed, size, kind, path, width
        rng = random.Random(seed)
        self.off = Vector((seed * 5.31, seed * 2.17, seed * 1.13))
        self.poly = _trail(size, rng) if path else np.zeros((0, 2))
        self.amp = 0.009 * size  # undulation amplitude in meters (10 m -> 0.16 m)

    def _n(self, x: float, y: float, f: float, o: int = 3) -> float:
        """Fractal noise at frequency f with o octaves, offset per seed so patches differ."""
        return noise.fractal(Vector((x * f, y * f, 0.0)) + self.off, 0.5, 2.0, o)

    def path_dist(self, xs: np.ndarray, ys: np.ndarray) -> np.ndarray:
        """Distance in meters to the trail centerline (irregular edge)."""
        if not self.path_on:
            return np.full(xs.shape, 99.0)
        p = np.stack([xs.ravel(), ys.ravel()], 1)
        d = np.sqrt(((p[:, None, :] - self.poly[None, :, :]) ** 2).sum(-1)).min(1)
        wob = np.array([self._n(x, y, 0.9, 2) for x, y in p]) * 0.5 * self.width
        return (d + wob).reshape(xs.shape)

    def at(self, xs: np.ndarray, ys: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        """Return heights (m) and mask (...,4) = (path, wet, grass, litter)."""
        d = self.path_dist(xs, ys)
        w = self.width
        core = 1.0 - _smooth(d, 0.32 * w, 0.62 * w)  # compacted bare dirt
        shoulder = _smooth(d, 0.45 * w, 0.8 * w) * (1.0 - _smooth(d, 0.8 * w, 1.5 * w))  # worn lip
        flat_x = xs.ravel()
        flat_y = ys.ravel()
        und = np.array([self._n(x, y, 0.12) + 0.5 * self._n(x + 40, y, 0.5, 2) for x, y in zip(flat_x, flat_y)]).reshape(xs.shape)
        hum = np.array([max(0.0, self._n(x + 9, y - 3, 0.9, 2)) for x, y in zip(flat_x, flat_y)]).reshape(xs.shape)
        fine = np.array([self._n(x - 5, y + 7, 6.0, 2) for x, y in zip(flat_x, flat_y)]).reshape(xs.shape)
        h = self.amp * 2.2 * und + 0.045 * hum * (1 - core) + 0.006 * fine
        h += -0.045 * core + 0.03 * shoulder  # trail cut with raised, worn edges
        rut = np.exp(-(((d - 0.18 * w) / (0.1 * w)) ** 2)) * 0.012  # faint wheel/boot lines
        h -= rut * core
        low = _smooth(-h, -0.02, 0.1)  # hollows collect water
        wet = np.clip(low * 1.2 + 0.12 * core * _smooth(und, 0.1, 0.3), 0, 1) * 0.7
        k = _KIND[self.kind]
        gnoise = np.array([self._n(x + 21, y + 4, 0.35) for x, y in zip(flat_x, flat_y)]).reshape(xs.shape)
        grass = np.clip(k["grass"] * (1 - core) * (0.55 + 1.6 * gnoise), 0, 1)
        if self.kind == "forest_floor":  # ground-cover patches
            grass = np.clip(0.55 * _smooth(gnoise, 0.05, 0.22), 0, 1) * (1 - core)
        litter = np.clip(k["litter"] * (1 - 0.8 * core) * (0.6 + 1.2 * np.abs(gnoise)), 0, 1)
        mask = np.stack([core * 0.85 + shoulder * 0.35, wet, grass, litter], -1)
        return h, mask


def ground_material(kind: str, seed: int = 0) -> bpy.types.Material:
    """Forest-floor material driven by the ``mask`` attribute.

    Uses scanned soil, leaf-litter and trail sets when downloaded (see
    ``organic_scan``); otherwise the procedural fallback below.
    """
    if all(scan_available(x) for x in ("stony_dirt_path", "leaves_forest_ground", "forest_floor")):
        return _scan_ground_material(kind, seed)
    m, nt, bsdf = new_material(f"ground_{kind}_{seed}")
    tc = node(nt, "ShaderNodeTexCoord")
    p = tc.outputs["Object"]
    attr = node(nt, "ShaderNodeAttribute", attribute_name="mask", attribute_type="GEOMETRY")
    sep = node(nt, "ShaderNodeSeparateColor")
    nt.links.new(attr.outputs["Color"], sep.inputs["Color"])
    path, wet, grass = sep.outputs["Red"], sep.outputs["Green"], sep.outputs["Blue"]
    litter = attr.outputs["Alpha"]  # the attribute node exposes alpha separately
    macro = noise_tex(nt, p, 0.35, 4.0)
    meso = noise_tex(nt, p, 2.2, 5.0)
    micro = noise_tex(nt, p, 40.0, 4.0)
    soil = ramp(nt, macro, [(0.0, (0.04, 0.02, 0.01)), (0.5, (0.085, 0.045, 0.02)), (1.0, (0.14, 0.078, 0.034))])
    # Leaf litter: stretched Voronoi cells, each a random leaf-brown.
    lv = node(nt, "ShaderNodeTexVoronoi", feature="F1")
    lv.inputs["Scale"].default_value = 26.0
    nt.links.new(p, lv.inputs["Vector"])
    lsep = node(nt, "ShaderNodeSeparateColor")
    nt.links.new(lv.outputs["Color"], lsep.inputs["Color"])
    leafcol = ramp(nt, lsep.outputs["Red"], [(0.0, (0.03, 0.017, 0.009)), (0.3, (0.1, 0.05, 0.016)), (0.6, (0.17, 0.09, 0.025)), (0.85, (0.08, 0.06, 0.02)), (1.0, (0.22, 0.14, 0.04))])
    leafcol = mix(nt, map_range(nt, lv.outputs["Distance"], 0.25, 0.55, 0.0, 0.7), leafcol, (0.02, 0.012, 0.007), "MULTIPLY")  # dark seams between leaves
    col = mix(nt, math_node(nt, "MULTIPLY", litter, map_range(nt, meso, 0.25, 0.5, 0.35, 1.0)), soil, leafcol)
    # Grass cover: blade-streaked greens with dry straw.
    gcol = ramp(nt, noise_tex(nt, p, 18.0, 4.0), [(0.0, (0.025, 0.055, 0.01)), (0.5, (0.06, 0.1, 0.016)), (1.0, (0.17, 0.17, 0.04))])
    col = mix(nt, math_node(nt, "MULTIPLY", grass, map_range(nt, micro, 0.25, 0.5, 0.6, 1.0)), col, gcol)
    # Bare trail: ochre dirt with dust, pebble speckle; brown-ochre, not gray.
    dirt = ramp(nt, noise_tex(nt, p, 6.0, 5.0), [(0.0, (0.13, 0.07, 0.03)), (0.5, (0.24, 0.135, 0.058)), (1.0, (0.34, 0.2, 0.09))])
    peb = voronoi(nt, p, 70.0, "F1")
    pebble = map_range(nt, peb, 0.3, 0.12)
    dirt = mix(nt, math_node(nt, "MULTIPLY", pebble, map_range(nt, noise_tex(nt, p, 8.0, 2.0), 0.45, 0.6, 0.0, 0.8)), dirt, (0.34, 0.26, 0.17))
    col = mix(nt, map_range(nt, math_node(nt, "ADD", path, math_node(nt, "MULTIPLY", math_node(nt, "SUBTRACT", meso, 0.5), 0.5)), 0.25, 0.55), col, dirt)
    # Wet patches darken and lose roughness; slight desaturation toward cool brown.
    col = mix(nt, math_node(nt, "MULTIPLY", map_range(nt, math_node(nt, "ADD", wet, math_node(nt, "MULTIPLY", math_node(nt, "SUBTRACT", meso, 0.5), 0.6)), 0.35, 0.7), 0.7), col, (0.02, 0.015, 0.011), "MULTIPLY")
    nt.links.new(col, bsdf.inputs["Base Color"])
    # Dirt has almost no specular; the default 0.5 washes dark albedo to gray at grazing sun.
    bsdf.inputs["Specular IOR Level"].default_value = 0.04
    rough = math_node(nt, "SUBTRACT", map_range(nt, micro, 0.3, 0.7, 0.82, 1.0), math_node(nt, "MULTIPLY", map_range(nt, wet, 0.5, 0.9), 0.4))
    nt.links.new(rough, bsdf.inputs["Roughness"])
    height = math_node(nt, "ADD", math_node(nt, "MULTIPLY", micro, 0.4), math_node(nt, "MULTIPLY", math_node(nt, "SUBTRACT", 1.0, lv.outputs["Distance"]), 0.8))
    height = math_node(nt, "ADD", height, math_node(nt, "MULTIPLY", pebble, 0.25))
    bump(nt, height, bsdf, 0.35, 0.03)
    return m


def _scatter(fld: _Field, rng: random.Random, area: float) -> dict[str, bmesh.types.BMesh]:
    """Leaves, pebbles, twigs and grass as joined bmeshes in world space."""
    k = _KIND[fld.kind]
    half = fld.size / 2 - 0.2
    bm_l, bm_p, bm_t, bm_g = (bmesh.new() for _ in range(4))
    leaf_base = [(0.1, 0.045, 0.012), (0.2, 0.1, 0.025), (0.28, 0.15, 0.03), (0.08, 0.07, 0.02), (0.14, 0.07, 0.02)]

    def place(n: int, weight_fn) -> list[tuple[float, float, float, float]]:
        xs = np.array([rng.uniform(-half, half) for _ in range(n * 2)])
        ys = np.array([rng.uniform(-half, half) for _ in range(n * 2)])
        h, mk = fld.at(xs, ys)
        keep = [i for i in range(len(xs)) if rng.random() < weight_fn(mk[i])][:n]
        return [(xs[i], ys[i], h[i], 0.0) for i in keep]

    # Dried leaves lie flat with random heading, tilted, curled; denser away from the trail core.
    nl = min(int(k["leaves_m2"] * area), 2200)
    for x, y, z, _ in place(nl, lambda m: 0.25 + 0.75 * m[3] * (1 - 0.7 * m[0])):
        size = rng.uniform(0.035, 0.075)
        az = rng.uniform(0, math.tau)
        tilt = Vector((rng.uniform(-0.15, 0.15), rng.uniform(-0.15, 0.15), 0))
        add_leaf(bm_l, Vector((x, y, z + 0.004)), Vector((math.cos(az), math.sin(az), 0.0)), _Z + tilt, size * 2.0, size, _jitter(rng, rng.choice(leaf_base), 0.1, 0.3), ns=4, nv=3, cup=rng.uniform(0.1, 0.4), droop=rng.uniform(-0.05, 0.12), fold=rng.uniform(0.05, 0.3))
    # Pebbles: rounded jittered icospheres, denser on the trail.
    npb = min(int(k["pebbles_m2"] * area * 3), 900)
    for x, y, z, _ in place(npb, lambda m: 0.2 + 0.8 * m[0]):
        r = rng.choice((0.012, 0.018, 0.025, 0.04, 0.07)) * rng.uniform(0.7, 1.3)
        res = bmesh.ops.create_icosphere(bm_p, subdivisions=1, radius=1.0)
        verts = [v for v in res["verts"]]
        sc = Vector((rng.uniform(0.8, 1.3), rng.uniform(0.7, 1.1), rng.uniform(0.45, 0.8)))
        rot = rng.uniform(0, math.tau)
        for v in verts:
            q = Vector((v.co.x * sc.x, v.co.y * sc.y, v.co.z * sc.z)) * r * (1 + 0.25 * noise.noise(v.co * 3 + Vector((x, y, 0)) * 7))
            c, s = math.cos(rot), math.sin(rot)
            v.co = Vector((q.x * c - q.y * s + x, q.x * s + q.y * c + y, q.z + z + r * 0.15))
    # Twigs: thin tubes with a bend, lying on the ground.
    ntw = min(int(k["twigs_m2"] * area), 120)
    for x, y, z, _ in place(ntw, lambda m: 0.3 + 0.7 * m[3]):
        ln = rng.uniform(0.12, 0.5)
        az = rng.uniform(0, math.tau)
        bend = rng.uniform(-0.25, 0.25)
        pts = []
        for q in range(5):
            s = q / 4
            a = az + bend * s
            pts.append(Vector((x + math.cos(a) * ln * s, y + math.sin(a) * ln * s, z + 0.012 + 0.01 * math.sin(s * 3))))
        add_tube(bm_t, pts, [rng.uniform(0.003, 0.007) * (1 - 0.6 * q / 4) for q in range(5)], 4, (0.05, 0.035, 0.022))
    # Grass tufts: across grassy kinds, plus a fringe on the trail border.
    ngr = min(int((k["grass"] * 7 + 1.0) * area), 1400)
    border = lambda m: (0.04 + 0.9 * max(0.0, 1.0 - abs(m[0] - 0.22) / 0.22)) if fld.path_on else 0.04
    for x, y, z, _ in place(ngr, lambda m: min(1.0, m[2] * 1.1 + 0.55 * border(m)) * (1 - 0.9 * m[0])):
        sub = bmesh.new()
        _grass(sub, random.Random(rng.randint(0, 10**6)), True)
        sc = rng.uniform(0.6, 1.5)
        rot = rng.uniform(0, math.tau)
        c, s = math.cos(rot), math.sin(rot)
        mp: dict[bmesh.types.BMVert, bmesh.types.BMVert] = {}
        uvl_s = sub.loops.layers.uv.get("UVMap")
        tl_s = sub.loops.layers.float_color.get("tint")
        uvl = bm_g.loops.layers.uv.get("UVMap") or bm_g.loops.layers.uv.new("UVMap")
        tl = bm_g.loops.layers.float_color.get("tint") or bm_g.loops.layers.float_color.new("tint")
        for v in sub.verts:
            mp[v] = bm_g.verts.new(Vector((v.co.x * c * sc - v.co.y * s * sc + x, v.co.x * s * sc + v.co.y * c * sc + y, v.co.z * sc + z)))
        for f in sub.faces:
            try:
                nf = bm_g.faces.new([mp[v] for v in f.verts])
            except ValueError:
                continue
            for a, b in zip(nf.loops, f.loops, strict=True):
                a[uvl].uv = b[uvl_s].uv
                a[tl] = b[tl_s]
        sub.free()
    return {"leaves": bm_l, "pebbles": bm_p, "twigs": bm_t, "grass": bm_g}


def make_ground_patch(seed: int, size_m: float = 10.0, kind: str = "forest_floor", path: bool = True, path_width: float = 1.5) -> bpy.types.Object:
    """Build a ground Object (size_m x size_m, centered) with child detail meshes.

    Example: ``make_ground_patch(4, 10.0, "forest_floor")``. Details (leaves,
    pebbles, twigs, grass) are children named ``<ground>_leaves`` etc.; a trail
    of ``path_width`` meters curves through the middle when ``path`` is true.
    """
    if kind not in GROUND_KINDS:
        raise ValueError(f"unknown ground kind {kind!r}; choose from {GROUND_KINDS}")
    fld = _Field(seed, size_m, kind, path, path_width)
    n = int(min(max(size_m / 0.12, 24), 130))  # about 12 cm cells, capped
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=n, y_segments=n, size=size_m / 2)
    xs = np.array([v.co.x for v in bm.verts])
    ys = np.array([v.co.y for v in bm.verts])
    h, mk = fld.at(xs, ys)
    for v, hh in zip(bm.verts, h, strict=True):
        v.co.z = float(hh)
    lay = bm.loops.layers.float_color.new("mask")
    for f in bm.faces:
        for lp in f.loops:
            m = mk[lp.vert.index]
            lp[lay] = (float(m[0]), float(m[1]), float(m[2]), float(m[3]))
    bm.verts.ensure_lookup_table()
    box_uv(bm, 1.0)
    ob = bm_to_object(bm, f"ground_{kind}_{seed}", [ground_material(kind, seed)], smooth=True, sharp_deg=None)
    parts = _scatter(fld, random.Random(seed + 1), size_m * size_m)
    mats = {
        "leaves": _leaf_mat(),
        "pebbles": rock_material("cobble", seed),
        "twigs": _twig_mat(),
        "grass": None,
    }
    from organic_foliage import foliage_material

    mats["grass"] = foliage_material("grass_tuft", seed)
    for name, pbm in parts.items():
        if not pbm.faces:
            pbm.free()
            continue
        child = bm_to_object(pbm, f"{ob.name}_{name}", [mats[name]], smooth=True, sharp_deg=None)
        child.parent = ob
    abm = bmesh.new()
    bmesh.ops.create_grid(abm, x_segments=1, y_segments=1, size=2000.0)
    apron = bm_to_object(abm, f"{ob.name}_apron", [ob.data.materials[0]], smooth=False, sharp_deg=None)
    apron.location.z = -0.15  # far ground so the horizon is never a black void
    apron.parent = ob
    ob["field_seed"] = seed
    ob["trail_polyline"] = [float(v) for v in fld.poly[:: max(1, len(fld.poly) // 40)].ravel()]
    return ob


def _leaf_mat() -> bpy.types.Material:
    """Dead-leaf shader: per-leaf tint, mottled, matte, a little translucent."""
    m, nt, bsdf = new_material("dead_leaf")
    tint = node(nt, "ShaderNodeAttribute", attribute_name="tint", attribute_type="GEOMETRY")
    uv = node(nt, "ShaderNodeUVMap", uv_map="UVMap")
    mot = noise_tex(nt, uv.outputs["UV"], 25.0, 3.0)
    col = mix(nt, map_range(nt, mot, 0.4, 0.7, 0.0, 0.45), tint.outputs["Color"], (0.03, 0.02, 0.01), "MULTIPLY")
    nt.links.new(col, bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.8
    bsdf.inputs["Specular IOR Level"].default_value = 0.08  # dry leaves are matte; default spec reflects blue sky
    nt.links.new(bump_from(nt, mot), bsdf.inputs["Normal"])
    return m


def bump_from(nt: bpy.types.NodeTree, height: bpy.types.NodeSocket) -> bpy.types.NodeSocket:
    """Normal output of a Bump node fed with ``height``."""
    b = node(nt, "ShaderNodeBump")
    b.inputs["Strength"].default_value = 0.4
    b.inputs["Distance"].default_value = 0.004
    nt.links.new(height, b.inputs["Height"])
    return b.outputs["Normal"]


def _twig_mat() -> bpy.types.Material:
    """Gray-brown dead wood."""
    m, nt, bsdf = new_material("twig")
    bsdf.inputs["Base Color"].default_value = (0.07, 0.05, 0.035, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.9
    return m


def _scan_ground_material(kind: str, seed: int) -> bpy.types.Material:
    """Scanned soil + leaf litter + ochre trail, blended by the ``mask`` attribute."""
    m, nt, bsdf = new_material(f"ground_scan_{kind}_{seed}")
    p = node(nt, "ShaderNodeTexCoord").outputs["Object"]
    attr = node(nt, "ShaderNodeAttribute", attribute_name="mask", attribute_type="GEOMETRY")
    sep = node(nt, "ShaderNodeSeparateColor")
    nt.links.new(attr.outputs["Color"], sep.inputs["Color"])
    path, wet, grass, litter = sep.outputs["Red"], sep.outputs["Green"], sep.outputs["Blue"], attr.outputs["Alpha"]
    macro = noise_tex(nt, p, 0.3, 3.0)
    meso = noise_tex(nt, p, 1.6, 4.0)
    soil_c, soil_r, soil_h = scan_inputs(nt, "stony_dirt_path", p, 0.55)
    leaf_c, leaf_r, leaf_h = scan_inputs(nt, "leaves_forest_ground", p, 0.7)
    trail_c, trail_r, trail_h = scan_inputs(nt, "forest_floor", p, 0.5)
    soil_c = grade(nt, soil_c, 0.5, 1.05, 1.9)  # scan soil is very dark: lift to loam
    # Trail: sandy scan multiplied toward brown-ochre (never gray).
    trail_c = mix(nt, 0.55, grade(nt, trail_c, 0.5, 1.0, 1.0), (0.78, 0.5, 0.28), "MULTIPLY")
    leaf_w = math_node(nt, "MULTIPLY", litter, map_range(nt, meso, 0.25, 0.55, 0.4, 1.0))
    col = mix(nt, leaf_w, soil_c, grade(nt, leaf_c, 0.5, 1.0, 0.9))
    gcol = ramp(nt, noise_tex(nt, p, 18.0, 4.0), [(0.0, (0.03, 0.06, 0.012)), (0.5, (0.07, 0.11, 0.018)), (1.0, (0.15, 0.15, 0.04))])
    col = mix(nt, math_node(nt, "MULTIPLY", grass, 0.8), col, gcol)
    path_w = map_range(nt, math_node(nt, "ADD", path, math_node(nt, "MULTIPLY", math_node(nt, "SUBTRACT", meso, 0.5), 0.35)), 0.25, 0.6)
    col = mix(nt, path_w, col, trail_c)
    col = mix(nt, math_node(nt, "MULTIPLY", map_range(nt, macro, 0.3, 0.7), 0.3), col, (0.55, 0.45, 0.35), "MULTIPLY")  # soft macro value drift
    # Wet: only smooth low-frequency puddles, a gentle 25% darkening.
    wet_w = map_range(nt, math_node(nt, "ADD", wet, math_node(nt, "MULTIPLY", math_node(nt, "SUBTRACT", macro, 0.5), 0.5)), 0.4, 0.8)
    col = mix(nt, math_node(nt, "MULTIPLY", wet_w, 0.6), col, (0.5, 0.42, 0.36), "MULTIPLY")
    nt.links.new(col, bsdf.inputs["Base Color"])
    bsdf.inputs["Specular IOR Level"].default_value = 0.04
    rough = mix(nt, path_w, mix(nt, leaf_w, soil_r, leaf_r), trail_r)
    rsep = node(nt, "ShaderNodeSeparateColor")
    nt.links.new(rough, rsep.inputs["Color"])
    nt.links.new(math_node(nt, "SUBTRACT", rsep.outputs["Red"], math_node(nt, "MULTIPLY", wet_w, 0.25), clamp=True), bsdf.inputs["Roughness"])
    height = mix(nt, path_w, mix(nt, leaf_w, soil_h, leaf_h), trail_h)
    hsep = node(nt, "ShaderNodeSeparateColor")
    nt.links.new(height, hsep.inputs["Color"])
    bump(nt, hsep.outputs["Red"], bsdf, 1.3, 0.05)
    return m
