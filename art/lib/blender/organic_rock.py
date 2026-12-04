"""Believable rocks for headless Blender 5.3: fractured, chipped, weathered.

``make_rock(seed, size_m, kind)`` builds a convex block by cutting an ellipsoid
with random planes (bisect), then adds three displacement scales (large form,
Voronoi chip scars + crack grooves, fine grain) so the surface is faceted and
irregular, NOT a smoothed blob. The material layers noise color, iron-oxide
streaks, lichen specks, roughness breakup, crevice AO, edge wear and moss on
upward-facing normals. Origin is at the base; the mesh is in meters.

Kinds: ``granite`` (blocky boulder), ``slab`` (flat sedimentary with bedding
ledges), ``cobble`` (rounded river stone, still pitted and uneven), ``mossy``
(granite with heavy moss cover).
"""

from __future__ import annotations

import math
import random
import sys
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import bmesh
import bpy
from mathutils import Vector, noise
from organic_scan import grade, scan_available, scan_inputs
from organic_nodes import (
    box_uv,
    bm_to_object,
    bump,
    map_range,
    math_node,
    mix,
    new_material,
    node,
    noise_tex,
    ramp,
    rand_unit,
    scaled,
    voronoi,
)


@dataclass(frozen=True)
class RockSpec:
    """Shape and surface recipe for one rock kind."""

    aspect: tuple[float, float, float]  # relative x/y/z radii before jitter
    cuts: tuple[int, int]  # random planar cuts (min, max)
    cut_depth: tuple[float, float]  # plane distance as a fraction of local radius
    large: float  # large-form displacement, fraction of size
    chip: float  # chip-scar amplitude, fraction of size
    crack: float  # crack groove depth, fraction of size
    grain: float  # fine grain amplitude, fraction of size
    smooth_iters: int  # Laplacian passes (rounding: cobbles)
    strata: float  # horizontal bedding ledge amplitude (fraction of size)
    moss: float  # 0..1 moss coverage on top faces
    base: tuple[float, float, float]  # linear base color
    base2: tuple[float, float, float]  # linear second tone
    scan: str = ""  # scanned PBR set id (acquire.py), used when downloaded
    scan_scale: float = 1.0  # tiles per meter
    tint: tuple[float, float, float] = (0.5, 1.0, 1.0)  # scan grade: hue, saturation, value


ROCK_KINDS: dict[str, RockSpec] = {
    "granite": RockSpec((1.0, 0.8, 0.7), (9, 15), (0.66, 0.9), 0.05, 0.035, 0.016, 0.0012, 0, 0.0, 0.1, (0.115, 0.095, 0.078), (0.21, 0.155, 0.1), "lichen_rock", 0.7, (0.52, 0.55, 1.5)),
    "slab": RockSpec((1.0, 0.75, 0.3), (7, 11), (0.72, 0.92), 0.03, 0.02, 0.014, 0.003, 0, 0.006, 0.05, (0.17, 0.13, 0.09), (0.27, 0.19, 0.11), "lichen_rock", 1.0, (0.53, 0.8, 1.9)),
    "cobble": RockSpec((1.0, 0.78, 0.55), (4, 7), (0.8, 0.95), 0.045, 0.012, 0.006, 0.003, 3, 0.0, 0.0, (0.12, 0.105, 0.09), (0.22, 0.17, 0.12), "lichen_rock", 2.2, (0.52, 0.55, 1.8)),
    "mossy": RockSpec((1.0, 0.85, 0.65), (8, 12), (0.7, 0.92), 0.06, 0.025, 0.012, 0.004, 1, 0.0, 0.95, (0.1, 0.09, 0.075), (0.17, 0.13, 0.09), "mossy_rock", 0.8, (0.5, 0.85, 1.0)),
}


def _hash3(p: Vector) -> Vector:
    """Cheap deterministic random unit vector for a cell position."""
    r = random.Random(int(p.x * 7919) * 31 + int(p.y * 104729) * 17 + int(p.z * 1299709))
    return rand_unit(r)


def _carve(rng: random.Random, spec: RockSpec, size: float) -> bmesh.types.BMesh:
    """Ellipsoid cut by random planes, subdivided but still faceted."""
    ax = [spec.aspect[i] * rng.uniform(0.85, 1.15) for i in range(3)]
    m = max(ax)
    radii = Vector([a / m * size / 2 for a in ax])
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * radii.x, v.co.y * radii.y, v.co.z * radii.z))
    for _ in range(rng.randint(*spec.cuts)):
        n = rand_unit(rng)
        if spec.aspect[2] < 0.3:  # slabs: bias to top/bottom and steep side cuts
            n.z *= 1.8
            n.normalize()
        local_r = 1.0 / math.sqrt((n.x / radii.x) ** 2 + (n.y / radii.y) ** 2 + (n.z / radii.z) ** 2)
        d = local_r * rng.uniform(*spec.cut_depth)
        geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
        res = bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=n * d, plane_no=n, clear_outer=True)
        cut = [e for e in res["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        if cut:
            bmesh.ops.edgeloop_fill(bm, edges=cut)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    # Break big flat caps so displacement has vertices to move.
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True)
    return bm


def _displace(bm: bmesh.types.BMesh, rng: random.Random, spec: RockSpec, size: float, seed: int) -> None:
    """Large form + chip scars + crack grooves + grain, along the vertex normals."""
    off = Vector((seed * 13.17, seed * 7.31, seed * 3.77))
    bm.normal_update()
    newp: list[Vector] = []
    for v in bm.verts:
        p = v.co
        q = (p / size) + off  # unit-ish space so frequencies are relative to rock size
        h = noise.fractal(q * 1.1, 0.5, 2.0, 3) * spec.large * size
        # Chip scars: each Voronoi cell is a small planar facet (flake scar).
        dists, pts = noise.voronoi(q * 3.2)
        cn = _hash3(pts[0])
        facet = (q * 3.2 - pts[0]).dot(cn) * 0.3
        h += facet * spec.chip * size * 3.0
        # Crack grooves along F2-F1 ridges.
        edge = dists[1] - dists[0]
        h -= max(0.0, 1.0 - edge / 0.09) * spec.crack * size
        if spec.strata:
            h += math.sin(p.z / size * 90.0 + noise.noise(q * 2.0) * 5.0) * spec.strata * size * 0.5
        h += noise.noise(q * 26.0) * spec.grain * size
        newp.append(p + v.normal * h)
    for v, p in zip(bm.verts, newp, strict=True):
        v.co = p
    if spec.smooth_iters:
        for _ in range(spec.smooth_iters):
            bmesh.ops.smooth_vert(bm, verts=bm.verts[:], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)


def rock_material(kind: str, seed: int = 0) -> bpy.types.Material:
    """Layered procedural rock shader (object-space coordinates, meters)."""
    spec = ROCK_KINDS[kind]
    m, nt, bsdf = new_material(f"rock_{kind}_{seed}")
    tc = node(nt, "ShaderNodeTexCoord")
    obj = tc.outputs["Object"]
    geo = node(nt, "ShaderNodeNewGeometry")
    # Distort the lookup so no texture reads as a perfect noise grid.
    vec = node(nt, "ShaderNodeMix", data_type="VECTOR")
    nt.links.new(obj, vec.inputs[4])
    n_warp = node(nt, "ShaderNodeTexNoise")
    nt.links.new(obj, n_warp.inputs["Vector"])
    n_warp.inputs["Scale"].default_value = 3.0
    nt.links.new(n_warp.outputs["Color"], vec.inputs[5])
    vec.inputs[0].default_value = 0.18
    pv = vec.outputs[1]
    macro = noise_tex(nt, pv, 1.6, 3.0)
    meso = noise_tex(nt, pv, 9.0, 5.0)
    micro = noise_tex(nt, pv, 70.0, 3.0)
    use_scan = scan_available(spec.scan)
    if use_scan:
        # Scanned albedo (triplanar, tile-broken) graded warm-neutral; procedural layers below add drift.
        s_col, s_rough, s_h = scan_inputs(nt, spec.scan, obj, spec.scan_scale)
        col = grade(nt, s_col, *spec.tint, jitter=0.03)
        blotch = map_range(nt, noise_tex(nt, pv, 2.4, 4.0), 0.35, 0.65)
        col = mix(nt, math_node(nt, "MULTIPLY", blotch, 0.35), col, (0.5, 0.4, 0.3), "MULTIPLY")  # macro value drift
        iron = map_range(nt, math_node(nt, "MULTIPLY", noise_tex(nt, scaled(nt, obj, 9.0, 9.0, 1.2), 2.2, 3.0), map_range(nt, macro, 0.3, 0.7)), 0.3, 0.55)
        col = mix(nt, math_node(nt, "MULTIPLY", iron, 0.45), col, (0.3, 0.14, 0.05), "SOFT_LIGHT")
    else:
        # Granite-like speckle (feldspar/quartz/biotite grains).
        grain = voronoi(nt, pv, 160.0, "F1")
        speckle = map_range(nt, grain, 0.0, 0.5, 1.0, 0.0)
        col = ramp(nt, map_range(nt, macro, 0.3, 0.7), [(0.0, spec.base), (1.0, spec.base2)])
        # Water stains and shadowed patches: big dark blotches break up the value.
        blotch = map_range(nt, noise_tex(nt, pv, 3.2, 4.0), 0.4, 0.62)
        col = mix(nt, math_node(nt, "MULTIPLY", blotch, 0.65), col, (0.035, 0.03, 0.026), "MIX")
        col = mix(nt, map_range(nt, meso, 0.35, 0.65, 0.0, 0.5), col, ramp(nt, meso, [(0.0, (0.07, 0.065, 0.06)), (1.0, (0.33, 0.3, 0.27))]), "MIX")
        col = mix(nt, map_range(nt, micro, 0.4, 0.62, 0.0, 0.35), col, (0.45, 0.43, 0.4), "SOFT_LIGHT")
        col = mix(nt, math_node(nt, "MULTIPLY", speckle, 0.22), col, (0.04, 0.035, 0.03), "MIX")
        # Iron-oxide streaks run down the rock (stretched noise, long in Z).
        streak = noise_tex(nt, scaled(nt, obj, 9.0, 9.0, 1.2), 2.2, 3.0)
        iron = map_range(nt, math_node(nt, "MULTIPLY", streak, map_range(nt, macro, 0.3, 0.7)), 0.28, 0.5)
        col = mix(nt, math_node(nt, "MULTIPLY", iron, 0.7), col, (0.2, 0.085, 0.025), "MIX")
        # Lichen specks: pale crusty disks on top/sides.
        lich_cells = voronoi(nt, noise_tex_vec(nt, pv, 4.0), 14.0, "F1")
        lich = math_node(nt, "MULTIPLY", map_range(nt, lich_cells, 0.2, 0.08), map_range(nt, noise_tex(nt, pv, 5.0, 2.0), 0.45, 0.58))
        col = mix(nt, math_node(nt, "MULTIPLY", lich, 0.6), col, ramp(nt, noise_tex(nt, pv, 9.0, 2.0), [(0.0, (0.42, 0.44, 0.27)), (0.6, (0.5, 0.5, 0.36)), (1.0, (0.55, 0.28, 0.07))]), "MIX")
    # Crevice dirt via ambient occlusion.
    ao = node(nt, "ShaderNodeAmbientOcclusion", inside=False)
    ao.inputs["Distance"].default_value = 0.35
    dirt = map_range(nt, ao.outputs["AO"], 0.15, 0.85, 1.0, 0.0)
    col = mix(nt, math_node(nt, "MULTIPLY", dirt, 0.75), col, (0.025, 0.02, 0.014), "MIX")
    # Edge wear: bevel normal vs. true normal marks convex edges, lighter and rougher.
    bev = node(nt, "ShaderNodeBevel")
    bev.inputs["Radius"].default_value = 0.02
    dot = node(nt, "ShaderNodeVectorMath", operation="DOT_PRODUCT")
    nt.links.new(bev.outputs["Normal"], dot.inputs[0])
    nt.links.new(geo.outputs["Normal"], dot.inputs[1])
    edge = map_range(nt, dot.outputs["Value"], 0.96, 0.75)
    edge = math_node(nt, "MULTIPLY", edge, map_range(nt, micro, 0.35, 0.65))
    col = mix(nt, math_node(nt, "MULTIPLY", edge, 0.35), col, (0.3, 0.28, 0.25), "MIX")
    # Moss on upward-facing normals, broken up by noise so there is no clean line.
    sep = node(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(geo.outputs["Normal"], sep.inputs["Vector"])
    up = math_node(nt, "ADD", sep.outputs["Z"], math_node(nt, "MULTIPLY", math_node(nt, "SUBTRACT", noise_tex(nt, pv, 6.0, 4.0), 0.5), 0.9))
    thresh = 0.95 - 1.0 * spec.moss
    patches = map_range(nt, noise_tex(nt, pv, 3.5, 3.0), 0.38, 0.6)  # moss grows in clumps, not a cap
    moss_mask = math_node(nt, "MULTIPLY", map_range(nt, up, thresh, thresh + 0.28), patches)
    if spec.moss > 0.0:
        moss_mask = math_node(nt, "MULTIPLY", moss_mask, map_range(nt, ao.outputs["AO"], 0.05, 0.5, 0.25, 1.0))
        moss_fine = noise_tex(nt, pv, 55.0, 4.0)
        moss_col = ramp(nt, moss_fine, [(0.0, (0.02, 0.05, 0.008)), (0.5, (0.08, 0.16, 0.014)), (0.8, (0.16, 0.26, 0.025)), (1.0, (0.28, 0.36, 0.05))])
        col = mix(nt, moss_mask, col, moss_col, "MIX")
    else:
        moss_mask = math_node(nt, "MULTIPLY", moss_mask, 0.0)
    nt.links.new(col, bsdf.inputs["Base Color"])
    bsdf.inputs["Specular IOR Level"].default_value = 0.12
    rough = s_rough if use_scan else ramp(nt, noise_tex(nt, pv, 14.0, 4.0), [(0.0, (0.62, 0.62, 0.62)), (1.0, (0.95, 0.95, 0.95))])
    nt.links.new(rough, bsdf.inputs["Roughness"])
    bsdf.inputs["Roughness"].default_value = 0.8
    rough_node = node(nt, "ShaderNodeSeparateColor")
    nt.links.new(rough, rough_node.inputs["Color"])
    rough_f = math_node(nt, "ADD", rough_node.outputs["Red"], math_node(nt, "MULTIPLY", moss_mask, 0.1))
    nt.links.new(rough_f, bsdf.inputs["Roughness"])
    # Bump: grain + meso pits + moss fuzz.
    height = math_node(nt, "ADD", math_node(nt, "MULTIPLY", micro, 0.5), math_node(nt, "MULTIPLY", meso, 0.7))
    height = math_node(nt, "ADD", height, math_node(nt, "MULTIPLY", noise_tex(nt, pv, 120.0, 2.0), math_node(nt, "MULTIPLY", moss_mask, 1.2)))
    if use_scan:
        sh = node(nt, "ShaderNodeSeparateColor")
        nt.links.new(s_h, sh.inputs["Color"])
        height = math_node(nt, "ADD", sh.outputs["Red"], math_node(nt, "MULTIPLY", height, 0.15))
        bump(nt, height, bsdf, 1.6, 0.02)
    else:
        bump(nt, height, bsdf, 2.2, 0.012)
    return m


def noise_tex_vec(nt: bpy.types.NodeTree, vec: bpy.types.NodeSocket, scale: float) -> bpy.types.NodeSocket:
    """Noise texture Color output used as a warped vector."""
    n = node(nt, "ShaderNodeTexNoise")
    nt.links.new(vec, n.inputs["Vector"])
    n.inputs["Scale"].default_value = scale
    return n.outputs["Color"]


def make_rock(seed: int, size_m: float = 1.0, kind: str = "granite", source: str = "procedural") -> bpy.types.Object:
    """Build one rock Object (longest dimension about ``size_m``), base at z=0.

    Example: ``make_rock(7, 1.4, "granite")``. Kinds: granite, slab, cobble, mossy.
    ``source='scan:rock_09'`` kitbashes a downloaded Poly Haven rock scan instead
    (``acquire.py fetch polyhaven:rock_09 /tmp/acquire/rock_09 1k``), normalized to ``size_m``.
    """
    if source.startswith("scan:"):
        return _scanned_rock(seed, size_m, source[5:])
    if source != "procedural":
        raise ValueError(f"unknown rock source {source!r}; use 'procedural' or 'scan:<id>'")
    if kind not in ROCK_KINDS:
        raise ValueError(f"unknown rock kind {kind!r}; choose from {sorted(ROCK_KINDS)}")
    spec = ROCK_KINDS[kind]
    rng = random.Random(seed)
    bm = _carve(rng, spec, size_m)
    # Extra resolution only where the displacement needs it.
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
    _displace(bm, rng, spec, size_m, seed)
    zmin = min(v.co.z for v in bm.verts)
    zmax = max(v.co.z for v in bm.verts)
    flat = zmin + (zmax - zmin) * 0.06
    for v in bm.verts:  # flat contact patch so it sits on the ground, then base at z=0
        v.co.z = max(v.co.z, flat) - zmin
    box_uv(bm, 1.0)
    ob = bm_to_object(bm, f"rock_{kind}_{seed}", [rock_material(kind, seed)], smooth=True, sharp_deg=75.0)
    ob.rotation_euler = (rng.uniform(-0.05, 0.05), rng.uniform(-0.05, 0.05), rng.uniform(0, math.tau))
    return ob


def _scanned_rock(seed: int, size_m: float, sid: str) -> bpy.types.Object:
    """Import a scanned rock model, normalize to meters (base at z=0), random heading."""
    import kitbash  # sibling module; imported lazily because it pulls in glTF import

    from organic_scan import SCAN_ROOT

    files = sorted((SCAN_ROOT / sid).glob("*.gltf")) + sorted((SCAN_ROOT / sid).glob("*.glb"))
    if not files:
        raise FileNotFoundError(f"no gltf for scan {sid!r} under {SCAN_ROOT}; run acquire.py fetch polyhaven:{sid}")
    objs = kitbash.import_asset(files[0])
    kitbash.normalize(objs, real_size_m=(size_m, size_m, size_m), origin="bottom_center")
    meshes = [o for o in objs if o.type == "MESH" and o.name in bpy.data.objects]
    ob = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for o in meshes:
            o.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.join()
    # kitbash.normalize fits the bbox but not to the requested longest side for these scans: rescale the mesh.
    zs = [v.co for v in ob.data.vertices]
    longest = max(max(c[i] for c in zs) - min(c[i] for c in zs) for i in range(3))
    k = size_m / longest if longest > 1e-9 else 1.0
    for v in ob.data.vertices:
        v.co *= k
    ob.name = f"rock_scan_{sid}_{seed}"
    ob.rotation_euler = (0.0, 0.0, random.Random(seed).uniform(0, math.tau))
    return ob
