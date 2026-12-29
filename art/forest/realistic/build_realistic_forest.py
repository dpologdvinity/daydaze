"""Hyperrealistic golden-hour forest, built and rendered headless (a skills test).

Run (from the repo root):

    nice -n 19 blender --background --factory-startup --python-exit-code 1 \
        --python art/forest/realistic/build_realistic_forest.py -- --out /tmp/forest-test

Flags after `--`:
    --out DIR     output directory (default /tmp/forest-test)
    --final       render 1920x1080 @ 128 samples to forest_final.png
                  (default: 960x540 @ 32 samples to forest_preview.png)
    --export      instead of the render, build ONE small game-ready patch
                  (a beech, a rock, an 8 m ground tile), bake its procedural
                  materials to images and write forest_patch.glb
    --quick       tiny 480x270 @ 12 samples debug render to forest_quick.png
    --cam A:B     debug camera, "x,y,z:tx,ty,tz" (position:target, meters)
    --no-render   build only (smoke test); --save-blend also writes forest.blend

The scene is all Python (bmesh + numpy + mathutils noise), seeded, in meters:
  - terrain: 0.35 m grid, three noise octaves, flattened and sunk along a
    winding dirt path; `pathd` (distance to the path) is stored per vertex so
    the ground shader paints the path with a ragged edge;
  - 4 tree variants (oak, beech, birch, spruce): tapered tube trunks with
    root flare, recursive branches, leaf/needle cards textured by a numpy-
    painted RGBA atlas (alpha-clipped, so the export is game-ready);
  - 4 rocks, 3 ferns, 2 grass clumps, a fallen log, leaf litter; all are
    linked-duplicate objects (shared meshes) placed with slope, path and
    spacing masks from a seeded RNG;
  - Sky Texture (multiple scattering) at 7 degrees elevation, a thin world
    volume for light shafts, AgX, a 1.7 m eye-height camera with shallow DOF.
"""

from __future__ import annotations

import argparse
import json
import math
import random
import struct
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Vector, noise

Z = Vector((0.0, 0.0, 1.0))
TEX_DIR = Path(__file__).resolve().parents[3] / "public" / "textures"
SEED = 7

# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------


def clear_scene() -> None:
    """Remove every object and orphan block left by the factory startup file."""
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images):
        for blk in list(coll):
            coll.remove(blk)


def smooth(t: float, a: float, b: float) -> float:
    """Smoothstep of t between a and b."""
    x = min(1.0, max(0.0, (t - a) / (b - a)))
    return x * x * (3 - 2 * x)


def path_x(y: float) -> float:
    """X of the path centerline at distance y down the trail (meters)."""
    return 5.5 * math.sin(y * 0.032) + 2.2 * math.sin(y * 0.085 + 1.3)


def rand_unit(rng: random.Random) -> Vector:
    """Uniform random unit vector."""
    while True:
        v = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))
        if 0.01 < v.length_squared <= 1:
            return v.normalized()


def to_mesh(bm: bmesh.types.BMesh, name: str, mats: list[bpy.types.Material]) -> bpy.types.Mesh:
    """Write a bmesh into a new mesh datablock with the given material slots."""
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    return me


def tris(me: bpy.types.Mesh) -> int:
    """Triangle count of a mesh."""
    return sum(len(p.vertices) - 2 for p in me.polygons)


# ---------------------------------------------------------------------------
# Shader-node helpers
# ---------------------------------------------------------------------------

Sock = bpy.types.NodeSocket


def node(nt: bpy.types.NodeTree, idname: str, **props: object) -> bpy.types.Node:
    """Create a node and set its properties."""
    n = nt.nodes.new(idname)
    for k, v in props.items():
        setattr(n, k, v)
    return n


def feed(nt: bpy.types.NodeTree, sock: Sock, val: object) -> None:
    """Link an output socket, or set a plain default value."""
    if isinstance(val, Sock):
        nt.links.new(val, sock)
    elif isinstance(val, tuple) and len(val) == 3:
        sock.default_value = (*val, 1.0)
    else:
        sock.default_value = val


def mix(nt: bpy.types.NodeTree, fac: object, a: object, b: object, blend: str = "MIX") -> Sock:
    """Color Mix node (5.x ShaderNodeMix, RGBA); returns the color result."""
    n = node(nt, "ShaderNodeMix", data_type="RGBA", blend_type=blend)
    feed(nt, n.inputs[0], fac)
    feed(nt, n.inputs[6], a)
    feed(nt, n.inputs[7], b)
    return n.outputs[2]


def ramp(nt: bpy.types.NodeTree, fac: object, stops: list[tuple[float, tuple[float, float, float]]]) -> Sock:
    """Color ramp with the given (position, linear rgb) stops."""
    n = node(nt, "ShaderNodeValToRGB")
    cr = n.color_ramp
    while len(cr.elements) < len(stops):
        cr.elements.new(0.5)
    for el, (p, c) in zip(cr.elements, stops, strict=True):
        el.position = p
        el.color = (*c, 1.0)
    feed(nt, n.inputs["Fac"], fac)
    return n.outputs["Color"]


def map_range(nt: bpy.types.NodeTree, val: object, a: float, b: float, c: float = 0.0, d: float = 1.0) -> Sock:
    """Clamped smoothstep Map Range."""
    n = node(nt, "ShaderNodeMapRange", interpolation_type="SMOOTHSTEP", clamp=True)
    feed(nt, n.inputs["Value"], val)
    n.inputs["From Min"].default_value = a
    n.inputs["From Max"].default_value = b
    n.inputs["To Min"].default_value = c
    n.inputs["To Max"].default_value = d
    return n.outputs["Result"]


def noise_tex(nt: bpy.types.NodeTree, vec: Sock, scale: float, detail: float = 4.0, kind: str = "FBM", **inp: float) -> Sock:
    """Noise Texture 'Fac' output; extra inputs by name (Roughness, Distortion...)."""
    n = node(nt, "ShaderNodeTexNoise", noise_type=kind)
    nt.links.new(vec, n.inputs["Vector"])
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = detail
    for k, v in inp.items():
        n.inputs[k.replace("_", " ")].default_value = v
    return n.outputs["Fac"]


def scaled(nt: bpy.types.NodeTree, vec: Sock, sx: float, sy: float, sz: float) -> Sock:
    """Vector * (sx, sy, sz) via a Mapping node."""
    n = node(nt, "ShaderNodeMapping")
    nt.links.new(vec, n.inputs["Vector"])
    n.inputs["Scale"].default_value = (sx, sy, sz)
    return n.outputs["Vector"]


def new_material(name: str) -> tuple[bpy.types.Material, bpy.types.NodeTree, bpy.types.Node]:
    """A material with its Principled BSDF, the default node tree otherwise."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True  # still accepted on 5.3
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    return m, nt, bsdf


def bump(nt: bpy.types.NodeTree, height: Sock, bsdf: bpy.types.Node, strength: float, dist: float = 0.02) -> None:
    """Bump node from a height field into the BSDF normal."""
    b = node(nt, "ShaderNodeBump")
    b.inputs["Strength"].default_value = strength
    b.inputs["Distance"].default_value = dist
    nt.links.new(height, b.inputs["Height"])
    nt.links.new(b.outputs["Normal"], bsdf.inputs["Normal"])


def load_tex(nt: bpy.types.NodeTree, rel: str, vec: Sock, colorspace: str = "sRGB") -> bpy.types.Node:
    """Image texture node for a repo texture (public/textures/<rel>)."""
    path = TEX_DIR / rel
    img = bpy.data.images.load(str(path), check_existing=True)
    img.colorspace_settings.name = colorspace
    n = node(nt, "ShaderNodeTexImage", image=img)
    nt.links.new(vec, n.inputs["Vector"])
    return n


# ---------------------------------------------------------------------------
# Materials
# ---------------------------------------------------------------------------


def bark_material(name: str, dark: tuple[float, float, float], light: tuple[float, float, float], birch: bool = False) -> bpy.types.Material:
    """Procedural bark: vertically stretched ridged noise, moss on the lower trunk."""
    m, nt, bsdf = new_material(name)
    tc = node(nt, "ShaderNodeTexCoord")
    obj = tc.outputs["Object"]
    sep = node(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(obj, sep.inputs["Vector"])
    if birch:
        # Horizontal lenticel bands: noise squashed along z, thresholded.
        v = scaled(nt, obj, 2.0, 2.0, 22.0)
        band = noise_tex(nt, v, 1.0, 3.0, Roughness=0.7)
        marks = map_range(nt, band, 0.52, 0.62)
        fine = noise_tex(nt, scaled(nt, obj, 30, 30, 8), 1.0, 5.0)
        base = ramp(nt, fine, [(0.3, light), (0.8, (light[0] * 0.7, light[1] * 0.68, light[2] * 0.62))])
        col = mix(nt, marks, base, dark)
        height = noise_tex(nt, scaled(nt, obj, 9, 9, 3), 1.0, 6.0)
    else:
        ridges = noise_tex(nt, scaled(nt, obj, 9, 9, 1.6), 1.0, 5.0, "RIDGED_MULTIFRACTAL", Offset=0.9, Gain=1.5)
        patch = noise_tex(nt, scaled(nt, obj, 1.5, 1.5, 0.6), 1.0, 3.0)
        col = ramp(nt, ridges, [(0.15, dark), (0.7, light)])
        col = mix(nt, patch, col, (light[0] * 1.3, light[1] * 1.25, light[2] * 1.1), "SOFT_LIGHT")
        # Moss: low on the trunk and patchy.
        low = map_range(nt, sep.outputs["Z"], 0.2, 3.5, 1.0, 0.0)
        mossn = noise_tex(nt, scaled(nt, obj, 3, 3, 0.8), 1.0, 5.0)
        moss = mix(nt, 1.0, ramp(nt, patch, [(0.3, (0.025, 0.05, 0.012)), (0.8, (0.05, 0.075, 0.02))]), (0, 0, 0, 1))
        mm = node(nt, "ShaderNodeMath", operation="MULTIPLY")
        nt.links.new(low, mm.inputs[0])
        nt.links.new(map_range(nt, mossn, 0.45, 0.7), mm.inputs[1])
        col = mix(nt, mm.outputs[0], col, moss)
        height = ridges
    nt.links.new(col, bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.88
    bump(nt, height, bsdf, 1.2, 0.03)
    return m


def cut_wood_material() -> bpy.types.Material:
    """End grain for the fallen log's broken end: pale rings."""
    m, nt, bsdf = new_material("wood_cut")
    tc = node(nt, "ShaderNodeTexCoord")
    wave = node(nt, "ShaderNodeTexWave", wave_type="RINGS", rings_direction="Z")
    nt.links.new(tc.outputs["Object"], wave.inputs["Vector"])
    wave.inputs["Scale"].default_value = 14
    wave.inputs["Distortion"].default_value = 3
    nt.links.new(ramp(nt, wave.outputs["Fac"], [(0.0, (0.22, 0.14, 0.07)), (1.0, (0.34, 0.24, 0.13))]), bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.8
    return m


def ground_material() -> bpy.types.Material:
    """Forest floor: photo grass/leaf tile (anti-tiled) + procedural litter, moss, dirt path."""
    m, nt, bsdf = new_material("ground")
    tc = node(nt, "ShaderNodeTexCoord")
    pos = tc.outputs["Object"]
    sepz = node(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(pos, sepz.inputs["Vector"])
    # Two scales of the same tile, blended by noise, kill visible repetition.
    t1 = load_tex(nt, "leafy_grass/diff.webp", scaled(nt, pos, 0.35, 0.35, 0.35))
    t2 = load_tex(nt, "leafy_grass/diff.webp", scaled(nt, pos, 0.083, 0.083, 0.083))
    photo = mix(nt, noise_tex(nt, pos, 0.4, 2.0), t1.outputs["Color"], t2.outputs["Color"])
    # Forest floor: darken and pull toward humus/leaf color.
    humus = mix(nt, 1.0, photo, (0.2, 0.16, 0.08), "MULTIPLY")
    vor = node(nt, "ShaderNodeTexVoronoi", voronoi_dimensions="3D")
    nt.links.new(scaled(nt, pos, 9, 9, 9), vor.inputs["Vector"])
    sepc = node(nt, "ShaderNodeSeparateColor")
    nt.links.new(vor.outputs["Color"], sepc.inputs["Color"])
    litter = ramp(nt, sepc.outputs["Red"], [(0.0, (0.09, 0.045, 0.015)), (0.35, (0.16, 0.085, 0.03)), (0.7, (0.07, 0.04, 0.02)), (1.0, (0.2, 0.13, 0.05))])
    lmask = map_range(nt, noise_tex(nt, pos, 0.9, 4.0), 0.25, 0.45)
    floor = mix(nt, lmask, humus, litter)
    moss = ramp(nt, noise_tex(nt, scaled(nt, pos, 3, 3, 3), 1.0, 5.0), [(0.0, (0.03, 0.055, 0.012)), (1.0, (0.07, 0.11, 0.025))])
    mmask = map_range(nt, noise_tex(nt, pos, 0.35, 3.0), 0.55, 0.75)
    floor = mix(nt, mmask, floor, moss)
    # Path: dirt with pebbles, ragged edge.
    pd = node(nt, "ShaderNodeAttribute", attribute_name="pathd", attribute_type="GEOMETRY")
    edge = noise_tex(nt, pos, 2.2, 5.0)
    sub = node(nt, "ShaderNodeMath", operation="SUBTRACT")
    nt.links.new(pd.outputs["Fac"], sub.inputs[0])
    mul = node(nt, "ShaderNodeMath", operation="MULTIPLY")
    nt.links.new(edge, mul.inputs[0])
    mul.inputs[1].default_value = 1.0
    nt.links.new(mul.outputs[0], sub.inputs[1])
    pmask = map_range(nt, sub.outputs[0], 0.35, 1.05, 1.0, 0.0)
    dirtn = noise_tex(nt, pos, 14.0, 6.0)
    dirt = ramp(nt, dirtn, [(0.2, (0.06, 0.037, 0.02)), (0.8, (0.15, 0.095, 0.052))])
    peb = node(nt, "ShaderNodeTexVoronoi", feature="F1")
    nt.links.new(pos, peb.inputs["Vector"])
    peb.inputs["Scale"].default_value = 38
    pebm = map_range(nt, peb.outputs["Distance"], 0.16, 0.24, 1.0, 0.0)
    dirt = mix(nt, pebm, dirt, (0.14, 0.1, 0.07))
    col = mix(nt, pmask, floor, dirt)
    nt.links.new(col, bsdf.inputs["Base Color"])
    rough = map_range(nt, pmask, 0.0, 1.0, 0.92, 0.97)
    nt.links.new(rough, bsdf.inputs["Roughness"])
    h = node(nt, "ShaderNodeMath", operation="ADD")
    nt.links.new(t1.outputs["Color"], node(nt, "ShaderNodeRGBToBW").inputs[0])
    nt.links.new(noise_tex(nt, pos, 60.0, 4.0), h.inputs[0])
    nt.links.new(peb.outputs["Distance"], h.inputs[1])
    bump(nt, h.outputs[0], bsdf, 0.5, 0.02)
    bsdf.inputs["Specular IOR Level"].default_value = 0.15
    return m


def rock_material() -> bpy.types.Material:
    """Mossy granite: photo rock tile, noise variation, moss on up-facing surfaces."""
    m, nt, bsdf = new_material("rock")
    tc = node(nt, "ShaderNodeTexCoord")
    pos = tc.outputs["Object"]
    t = load_tex(nt, "rock_face/diff.webp", scaled(nt, pos, 0.9, 0.9, 0.9))
    base = mix(nt, 0.5, t.outputs["Color"], (0.14, 0.135, 0.125), "MULTIPLY")
    var = noise_tex(nt, scaled(nt, pos, 2, 2, 2), 1.0, 4.0)
    base = mix(nt, map_range(nt, var, 0.4, 0.6, 0.0, 0.5), base, (0.2, 0.17, 0.12), "SOFT_LIGHT")
    geo = node(nt, "ShaderNodeNewGeometry")
    sep = node(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(geo.outputs["Normal"], sep.inputs["Vector"])
    top = map_range(nt, sep.outputs["Z"], 0.35, 0.85)
    mn = map_range(nt, noise_tex(nt, scaled(nt, pos, 4, 4, 4), 1.0, 6.0), 0.35, 0.6)
    mul = node(nt, "ShaderNodeMath", operation="MULTIPLY")
    nt.links.new(top, mul.inputs[0])
    nt.links.new(mn, mul.inputs[1])
    moss = ramp(nt, noise_tex(nt, scaled(nt, pos, 18, 18, 18), 1.0, 4.0), [(0.0, (0.03, 0.055, 0.012)), (1.0, (0.08, 0.12, 0.03))])
    nt.links.new(mix(nt, mul.outputs[0], base, moss), bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.85
    bump(nt, t.outputs["Color"], bsdf, 0.6, 0.04)
    return m


def foliage_material(name: str, img: bpy.types.Image | None, translucent: float = 0.4) -> bpy.types.Material:
    """Leaf/needle material: atlas color x per-card tint (color attribute `col`),
    alpha from the atlas, a translucent lobe so back-lit foliage glows."""
    m, nt, _ = new_material(name)
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = node(nt, "ShaderNodeOutputMaterial")
    bsdf = node(nt, "ShaderNodeBsdfPrincipled")
    col_attr = node(nt, "ShaderNodeAttribute", attribute_name="col", attribute_type="GEOMETRY")
    objinfo = node(nt, "ShaderNodeObjectInfo")
    alpha: object = 1.0
    color: Sock = col_attr.outputs["Color"]
    if img is not None:
        tx = node(nt, "ShaderNodeTexImage", image=img, extension="CLIP")
        nt.links.new(node(nt, "ShaderNodeUVMap", uv_map="UVMap").outputs["UV"], tx.inputs["Vector"])
        color = mix(nt, 1.0, tx.outputs["Color"], color, "MULTIPLY")
        alpha = tx.outputs["Alpha"]
    # Per-instance value shift so a stand of identical trees isn't uniform.
    hsv = node(nt, "ShaderNodeHueSaturation")
    nt.links.new(color, hsv.inputs["Color"])
    r = node(nt, "ShaderNodeMath", operation="MULTIPLY_ADD")
    nt.links.new(objinfo.outputs["Random"], r.inputs[0])
    r.inputs[1].default_value = 0.3
    r.inputs[2].default_value = 0.85
    nt.links.new(r.outputs[0], hsv.inputs["Value"])
    nt.links.new(hsv.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.55
    bsdf.inputs["Specular IOR Level"].default_value = 0.3
    tr = node(nt, "ShaderNodeBsdfTranslucent")
    tint = mix(nt, 0.4, hsv.outputs["Color"], (0.5, 0.45, 0.05), "MULTIPLY")
    nt.links.new(tint, tr.inputs["Color"])
    mixs = node(nt, "ShaderNodeMixShader")
    mixs.inputs[0].default_value = translucent
    nt.links.new(bsdf.outputs["BSDF"], mixs.inputs[1])
    nt.links.new(tr.outputs["BSDF"], mixs.inputs[2])
    shader: Sock = mixs.outputs["Shader"]
    if img is not None:
        clear = node(nt, "ShaderNodeBsdfTransparent")
        am = node(nt, "ShaderNodeMixShader")
        feed(nt, am.inputs[0], alpha)
        nt.links.new(clear.outputs["BSDF"], am.inputs[1])
        nt.links.new(shader, am.inputs[2])
        shader = am.outputs["Shader"]
    nt.links.new(shader, out.inputs["Surface"])
    return m


def litter_material() -> bpy.types.Material:
    """Fallen leaf: per-instance random color from rust through ochre to brown."""
    m, nt, bsdf = new_material("litter")
    r = node(nt, "ShaderNodeObjectInfo").outputs["Random"]
    c = ramp(nt, r, [(0.0, (0.04, 0.02, 0.01)), (0.3, (0.14, 0.07, 0.02)), (0.6, (0.2, 0.13, 0.04)), (1.0, (0.08, 0.06, 0.02))])
    nt.links.new(c, bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.7
    return m


# ---------------------------------------------------------------------------
# Leaf-card atlases (numpy-painted RGBA; also what the game export ships)
# ---------------------------------------------------------------------------


def paint_atlas(kind: str, size: int = 512, seed: int = 1) -> np.ndarray:
    """RGBA float array (sRGB-encoded) with a spray of broad leaves or needles."""
    rng = np.random.default_rng(seed)
    ys, xs = np.mgrid[0:size, 0:size].astype(np.float32) / size
    img = np.zeros((size, size, 4), np.float32)
    base = np.array({"broad": (0.27, 0.40, 0.13), "needle": (0.13, 0.25, 0.12)}[kind], np.float32)
    img[..., :3] = base  # bleed color into the transparent texels (no dark fringe)

    def stamp(cx: float, cy: float, ang: float, length: float, width: float, shade: float) -> None:
        dx, dy = xs - cx, ys - cy
        u = (dx * math.cos(ang) + dy * math.sin(ang)) / (length / 2)
        v = (-dx * math.sin(ang) + dy * math.cos(ang)) / (width / 2)
        inside = (np.abs(u) <= 1) & (np.abs(v) <= np.clip(1 - np.abs(u) ** 1.7, 0, 1) ** 0.7)
        vein = np.abs(v) < 0.07
        c = base * shade * (0.85 + 0.3 * (1 - np.abs(v))[..., None]) * (1.0 + 0.25 * vein[..., None])
        img[inside, :3] = c[inside]
        img[inside, 3] = 1.0

    if kind == "broad":
        for _ in range(16):
            cx, cy = rng.uniform(0.2, 0.8), rng.uniform(0.15, 0.85)
            ang = math.atan2(cy - 0.1, cx - 0.5) + rng.normal(0, 0.5)
            stamp(cx, cy, ang, rng.uniform(0.25, 0.34), rng.uniform(0.11, 0.16), rng.uniform(0.75, 1.25))
    else:
        for i in range(24):  # a twig with paired needle rows
            y0 = 0.05 + 0.9 * i / 24
            for side in (-1, 1):
                stamp(0.5 + side * 0.07, y0, math.pi / 2 + side * 0.9, 0.2, 0.022, rng.uniform(0.8, 1.2))
        stamp(0.5, 0.5, math.pi / 2, 0.95, 0.018, 0.5)
    return np.clip(img, 0.0, 1.0)


def make_atlas_image(kind: str, out_dir: Path) -> bpy.types.Image:
    """Paint, save (PNG, straight alpha) and return the atlas image."""
    arr = paint_atlas(kind)
    img = bpy.data.images.new(f"atlas_{kind}", arr.shape[1], arr.shape[0], alpha=True)
    img.pixels.foreach_set(arr.ravel())
    img.alpha_mode = "STRAIGHT"
    img.filepath_raw = str(out_dir / f"leaf_{kind}.png")
    img.file_format = "PNG"
    img.save()
    return img


# ---------------------------------------------------------------------------
# Geometry builders
# ---------------------------------------------------------------------------


def tube(bm: bmesh.types.BMesh, pts: list[Vector], radii: list[float], sides: int, mat: int, flare: float = 0.0, phase: float = 0.0) -> None:
    """Closed tapered tube along pts. Optional buttress-root flare near the base."""
    n = len(pts)
    rings: list[list[bmesh.types.BMVert]] = []
    prev: Vector | None = None
    cum = 0.0
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        if prev is None:
            ref = Vector((1, 0, 0)) if abs(t.x) < 0.9 else Vector((0, 1, 0))
            nv = (ref - t * ref.dot(t)).normalized()
        else:
            nv = (prev - t * prev.dot(t)).normalized()
        prev = nv
        bv = t.cross(nv)
        if i:
            cum += (p - pts[i - 1]).length
        ring = []
        for k in range(sides):
            a = 2 * math.pi * k / sides
            r = radii[i]
            if flare:
                r *= 1 + flare * math.exp(-cum / 0.9) * (0.25 + 0.75 * max(0.0, math.cos(5 * a + phase)) ** 2)
            ring.append(bm.verts.new(p + (nv * math.cos(a) + bv * math.sin(a)) * r))
        rings.append(ring)
    for i in range(n - 1):
        for k in range(sides):
            k1 = (k + 1) % sides
            f = bm.faces.new((rings[i][k], rings[i][k1], rings[i + 1][k1], rings[i + 1][k]))
            f.material_index = mat
            f.smooth = True
    tip = bm.verts.new(pts[-1] + (pts[-1] - pts[-2]).normalized() * radii[-1] * 0.5)
    for k in range(sides):
        f = bm.faces.new((rings[-1][k], rings[-1][(k + 1) % sides], tip))
        f.material_index = mat
        f.smooth = True


def card(bm: bmesh.types.BMesh, center: Vector, normal: Vector, size: float, rng: random.Random, tint: tuple[float, float, float], mat: int, fold: float = 0.12) -> None:
    """A folded 2x3-vertex leaf card with UVs, vertex-color tint (`col`)."""
    n = normal.normalized()
    tv = n.cross(rand_unit(rng))
    if tv.length < 0.01:
        tv = n.cross(Z)
    tv.normalize()
    bv = n.cross(tv)
    w = size
    cols = (-1.0, 0.0, 1.0)
    vs = []
    for j, h in enumerate((-0.5, 0.5)):
        for i, c in enumerate(cols):
            vs.append((bm.verts.new(center + tv * (c * w / 2) + bv * (h * w) + n * (fold * w * (1 - abs(c)))), (i / 2, j)))
    uv = bm.loops.layers.uv["UVMap"]
    cl = bm.loops.layers.float_color.get("col") or bm.loops.layers.float_color.new("col")
    for a, b, c, d in ((0, 1, 4, 3), (1, 2, 5, 4)):
        f = bm.faces.new((vs[a][0], vs[b][0], vs[c][0], vs[d][0]))
        f.material_index = mat
        f.smooth = True
        for lp, (_, uvc) in zip(f.loops, (vs[a], vs[b], vs[c], vs[d]), strict=True):
            lp[uv].uv = uvc
            lp[cl] = (*tint, 1.0)


@dataclass
class TreeSpec:
    """Parameters of one tree variant (all lengths in meters)."""

    name: str
    height: float
    trunk_r: float
    bark: int
    leaf: int
    depth: int
    children: list[int]  # branch count per level
    first: list[float]  # start fraction along parent per level
    angle: list[float]  # degrees from parent axis per level
    ratio: list[float]  # child length / parent length per level
    grav: list[float]  # per-step downward bend per level
    lean: list[float]  # per-step upward pull per level
    leaf_size: float
    leaves_per_pt: float
    leaf_from: int  # first level that carries cards
    tint: tuple[float, float, float]
    whorl: bool = False
    envelope: Callable[[float], float] = field(default=lambda f: 1.0)


@dataclass
class TreeCtx:
    """Mutable state while a tree grows."""

    bm: bmesh.types.BMesh
    rng: random.Random
    spec: TreeSpec
    lod: float
    base_z: float
    tip_z: float


def grow(c: TreeCtx, pos: Vector, d: Vector, length: float, r0: float, level: int) -> None:
    """Grow one branch (recursively) with tube geometry and leaf cards."""
    s, rng = c.spec, c.rng
    step = (0.4 if level == 0 else 0.28) / (1.0 if c.lod >= 1 else 0.7)
    n = max(3, int(length / step))
    pts = [pos.copy()]
    dd = d.copy()
    for _ in range(n):
        dd = (dd + rand_unit(rng) * (0.16 if level else 0.05) + Z * (s.lean[level] - s.grav[level])).normalized()
        pts.append(pts[-1] + dd * step)
    radii = [r0 * (1 - 0.93 * (i / n)) ** 0.95 for i in range(n + 1)]
    sides = max(4, int((12, 8, 6, 5)[min(level, 3)] * (1 if c.lod >= 1 else 0.7)))
    tube(c.bm, pts, radii, sides, s.bark, flare=0.5 if level == 0 else 0.0, phase=rng.uniform(0, 6.28))
    if level >= s.leaf_from:
        for i in range(2, len(pts)):
            k = s.leaves_per_pt * c.lod
            cnt = int(k) + (1 if rng.random() < k - int(k) else 0)
            for _ in range(cnt):
                nrm = rand_unit(rng) + Z * 0.9 + (pts[i] - Vector((pts[0].x, pts[0].y, pts[i].z))) * 0.04
                tint = (1 + rng.uniform(-0.12, 0.12), 1 + rng.uniform(-0.08, 0.1), 1 + rng.uniform(-0.1, 0.05))
                card(c.bm, pts[i] + rand_unit(rng) * 0.25, nrm, s.leaf_size * rng.uniform(0.8, 1.2), rng, tint, s.leaf)
    if level >= s.depth:
        return
    cnt = max(1, round(s.children[level] * (c.lod if level else 1)))
    for j in range(cnt):
        f = s.first[level] + (0.97 - s.first[level]) * ((j + rng.uniform(0, 0.8)) / cnt if s.whorl and level == 0 else rng.random())
        i = min(n - 1, max(1, int(f * n)))
        env = s.envelope((pts[i].z - c.base_z) / max(0.1, c.tip_z - c.base_z)) if level == 0 else 1.0
        if env <= 0.02:
            continue
        ax = rand_unit(rng).cross(dd).normalized()
        ang = math.radians(s.angle[level] * rng.uniform(0.75, 1.25))
        dirc = (dd * math.cos(ang) + ax * math.sin(ang)).normalized()
        grow(c, pts[i].copy(), dirc, length * s.ratio[level] * env * rng.uniform(0.7, 1.15), radii[i] * 0.72, level + 1)


def tree_specs(atlas_broad: int, atlas_needle: int) -> dict[str, TreeSpec]:
    """The four variants. bark/leaf are material slot indices of the tree mesh."""
    return {
        "oak": TreeSpec("oak", 15, 0.5, 0, 1, 3, [9, 6, 5], [0.3, 0.2, 0.2], [55, 45, 40], [0.6, 0.6, 0.6], [0.0, 0.01, 0.015, 0.02], [0.02, 0.03, 0.04, 0.04], 0.9, 2.0, 1, (1.0, 1.0, 1.0)),
        "beech": TreeSpec("beech", 20, 0.36, 0, 1, 3, [12, 5, 4], [0.3, 0.2, 0.2], [38, 42, 40], [0.5, 0.6, 0.6], [0.0, 0.0, 0.01, 0.01], [0.04, 0.03, 0.03, 0.03], 1.15, 2.2, 1, (0.9, 1.05, 0.85)),
        "birch": TreeSpec("birch", 14, 0.17, 2, 1, 2, [13, 5], [0.3, 0.25], [34, 45], [0.45, 0.6], [0.0, 0.02, 0.05], [0.04, 0.02, 0.0], 0.85, 2.4, 1, (1.15, 1.1, 0.7)),
        "spruce": TreeSpec("spruce", 22, 0.3, 0, 3, 1, [64], [0.1], [84], [0.34], [0.0, 0.015], [0.0, 0.01], 1.7, 3.0, 1, (1.0, 1.0, 1.0), True, lambda f: max(0.0, 1.0 - f) ** 0.9 + 0.05),
    }


def build_tree(spec: TreeSpec, seed: int, lod: float = 1.0) -> bmesh.types.BMesh:
    """Grow a full tree into one bmesh (bark faces + leaf cards)."""
    rng = random.Random(seed)
    bm = bmesh.new()
    bm.loops.layers.uv.new("UVMap")
    bm.loops.layers.float_color.new("col")
    ctx = TreeCtx(bm, rng, spec, lod, 0.0, spec.height)
    # Sunk 0.2 m so the flared roots bury into the terrain.
    grow(ctx, Vector((0, 0, -0.2)), Vector((rng.uniform(-0.04, 0.04), rng.uniform(-0.04, 0.04), 1.0)).normalized(), spec.height, spec.trunk_r, 0)
    return bm


def build_rock(seed: int, scale: tuple[float, float, float], rough: float) -> bmesh.types.BMesh:
    """Noise-displaced icosphere, flattened bottom, squashed non-uniformly."""
    rng = random.Random(seed)
    noise.seed_set(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
    off = Vector((rng.uniform(-9, 9), rng.uniform(-9, 9), rng.uniform(-9, 9)))
    for v in bm.verts:
        p = v.co.copy()
        n1 = noise.fractal(p * 1.1 + off, 1.0, 2.0, 5)
        n2 = noise.noise(p * 3.5 + off)
        ridge = 1 - abs(noise.noise(p * 2.0 + off * 2))
        v.co = p * (1 + 0.28 * n1 + rough * 0.07 * n2 - 0.1 * ridge * ridge)
        v.co.z = max(v.co.z, -0.55) if v.co.z < 0 else v.co.z
        v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
    for f in bm.faces:
        f.smooth = True
    return bm


def build_fern(seed: int, fronds: int, length: float) -> bmesh.types.BMesh:
    """Radial fern: arching fronds with paired leaflets (real geometry)."""
    rng = random.Random(seed)
    bm = bmesh.new()
    cl = bm.loops.layers.float_color.new("col")
    for f in range(fronds):
        az = 2 * math.pi * (f + rng.uniform(-0.3, 0.3)) / fronds
        out = Vector((math.cos(az), math.sin(az), 0))
        ln = length * rng.uniform(0.7, 1.15)
        rise = rng.uniform(0.5, 0.9)
        segs = 12
        spine = []
        for i in range(segs + 1):
            t = i / segs
            spine.append(out * (ln * t * 0.9) + Z * (ln * (rise * t - 0.75 * t * t) + 0.04))
        side = out.cross(Z)
        for i in range(2, segs + 1):
            t = i / segs
            lw = ln * 0.16 * math.sin(math.pi * min(1, t * 1.05) ** 0.8) + 0.01
            tang = (spine[min(i + 1, segs)] - spine[i - 1]).normalized()
            for sgn in (-1, 1):
                base = spine[i]
                tip = base + side * sgn * lw + tang * lw * 0.45 - Z * lw * 0.25
                mid = base + tang * 0.035 + side * sgn * lw * 0.5 + Z * lw * 0.12
                v0, v1, v2 = bm.verts.new(base), bm.verts.new(tip), bm.verts.new(mid)
                v3 = bm.verts.new(base + tang * 0.05)
                fa = bm.faces.new((v0, v2, v1) if sgn > 0 else (v0, v1, v2))
                fb = bm.faces.new((v0, v3, v2) if sgn > 0 else (v0, v2, v3))
                g = 1 - t * 0.35
                for face in (fa, fb):
                    face.smooth = True
                    for lp in face.loops:
                        lp[cl] = (0.05 * g * rng.uniform(0.85, 1.2), 0.14 * g, 0.02 * g, 1.0)
    return bm


def build_grass(seed: int, blades: int, height: float) -> bmesh.types.BMesh:
    """Clump of curved tapered blades, color darker at the root."""
    rng = random.Random(seed)
    bm = bmesh.new()
    cl = bm.loops.layers.float_color.new("col")
    for _ in range(blades):
        a = rng.uniform(0, 6.28)
        r0 = rng.uniform(0, 0.07)
        base = Vector((math.cos(a) * r0, math.sin(a) * r0, 0))
        h = height * rng.uniform(0.5, 1.15)
        lean = Vector((math.cos(rng.uniform(0, 6.28)), math.sin(rng.uniform(0, 6.28)), 0)) * rng.uniform(0.1, 0.5) * h
        side = Vector((-math.sin(a), math.cos(a), 0)) * 0.0035
        hue = rng.uniform(-0.15, 0.15)
        prev = None
        for i in range(5):
            t = i / 4
            w = 1 - t * 0.9
            c = base + lean * t * t + Z * (h * t * (1 - 0.15 * t))
            pair = (bm.verts.new(c - side * w), bm.verts.new(c + side * w)) if i < 4 else (bm.verts.new(c), bm.verts.new(c))
            if prev:
                fcs = [bm.faces.new((prev[0], prev[1], pair[1], pair[0]))] if i < 4 else [bm.faces.new((prev[0], prev[1], pair[0]))]
                for face in fcs:
                    face.smooth = True
                    for lp in face.loops:
                        tt = t
                        lp[cl] = (0.035 + 0.12 * tt + hue * 0.05, 0.075 + 0.15 * tt + hue * 0.03, 0.012 + 0.02 * tt, 1.0)
            prev = pair
    return bm


def build_leaf_litter() -> bmesh.types.BMesh:
    """One flat fallen leaf (6-gon fan around a raised center), about 9 cm long."""
    bm = bmesh.new()
    pts = [(-0.045, 0.0), (-0.02, 0.022), (0.02, 0.028), (0.045, 0.0), (0.02, -0.028), (-0.02, -0.022)]
    vs = [bm.verts.new((x, y, 0.0)) for x, y in pts]
    c = bm.verts.new((0.0, 0.0, 0.004))
    for i in range(len(vs)):
        bm.faces.new((vs[i], vs[(i + 1) % len(vs)], c)).smooth = True
    return bm


def build_log(seed: int, cut_mat: int) -> bmesh.types.BMesh:
    """Fallen trunk: slightly bowed, broken jagged end, flat-cut end cap."""
    rng = random.Random(seed)
    bm = bmesh.new()
    pts = [Vector((i * 0.4, 0.05 * math.sin(i * 0.5), 0.0)) for i in range(13)]
    radii = [0.3 * (1 - 0.18 * i / 12) * rng.uniform(0.96, 1.04) for i in range(13)]
    tube(bm, pts, radii, 12, 0, flare=0.6)
    # Rough up the tip (broken end) by jittering its fan apex.
    bm.verts.ensure_lookup_table()
    bm.verts[-1].co += Vector((0.1, 0.03, 0.05))
    # Flat disc cap on the root end with the ring material.
    ring = [v for v in bm.verts if v.co.x < 0.01 and abs(v.co.x) < 0.2][:12]
    if len(ring) >= 3:
        try:
            f = bm.faces.new(ring)
            f.material_index = cut_mat
        except ValueError:
            pass
    return bm


# ---------------------------------------------------------------------------
# Terrain
# ---------------------------------------------------------------------------


class Terrain:
    """Height field + mesh. Sampling is bilinear on the generated grid."""

    def __init__(self, x0: float, x1: float, y0: float, y1: float, step: float) -> None:
        """Heightfield over [x0,x1]x[y0,y1] sampled every step meters from layered Blender noise (seeded by SEED)."""
        self.x0, self.y0, self.step = x0, y0, step
        self.nx = int((x1 - x0) / step) + 1
        self.ny = int((y1 - y0) / step) + 1
        xs = x0 + np.arange(self.nx) * step
        ys = y0 + np.arange(self.ny) * step
        noise.seed_set(SEED)
        self.h = np.zeros((self.nx, self.ny), np.float32)
        self.pd = np.zeros((self.nx, self.ny), np.float32)
        for j, y in enumerate(ys):
            cx = path_x(float(y))
            base_c = self._raw(cx, float(y))
            for i, x in enumerate(xs):
                raw = self._raw(float(x), float(y))
                d = abs(float(x) - cx)
                w = smooth(d, 1.2, 5.5)  # 0 on the path, 1 well away
                # Path bed follows the smoothed centerline height, sunk 5 cm.
                z = base_c * 0.85 * (1 - w) + raw * w - 0.05 * (1 - smooth(d, 0.0, 1.3))
                self.h[i, j] = z
                self.pd[i, j] = d

    @staticmethod
    def _raw(x: float, y: float) -> float:
        p = Vector((x, y, 0.0))
        return 2.6 * noise.noise(p / 55) + 0.8 * noise.noise(p / 14 + Vector((9, 3, 0))) + 0.12 * noise.noise(p / 2.2 + Vector((4, 8, 0)))

    def z(self, x: float, y: float) -> float:
        """Bilinear height at world x, y (clamped to the grid)."""
        fx = min(max((x - self.x0) / self.step, 0.0), self.nx - 1.001)
        fy = min(max((y - self.y0) / self.step, 0.0), self.ny - 1.001)
        i, j = int(fx), int(fy)
        tx, ty = fx - i, fy - j
        h = self.h
        return float((h[i, j] * (1 - tx) + h[i + 1, j] * tx) * (1 - ty) + (h[i, j + 1] * (1 - tx) + h[i + 1, j + 1] * tx) * ty)

    def slope(self, x: float, y: float) -> float:
        """Slope magnitude (rise over run) by central differences."""
        e = 0.6
        dx = (self.z(x + e, y) - self.z(x - e, y)) / (2 * e)
        dy = (self.z(x, y + e) - self.z(x, y - e)) / (2 * e)
        return math.hypot(dx, dy)

    def normal(self, x: float, y: float) -> Vector:
        """Surface normal at x, y."""
        e = 0.4
        dx = (self.z(x + e, y) - self.z(x - e, y)) / (2 * e)
        dy = (self.z(x, y + e) - self.z(x, y - e)) / (2 * e)
        return Vector((-dx, -dy, 1.0)).normalized()

    def to_object(self, mat: bpy.types.Material) -> bpy.types.Object:
        """Build the terrain mesh with the `pathd` attribute and link it."""
        nx, ny = self.nx, self.ny
        xs = self.x0 + np.arange(nx, dtype=np.float32) * self.step
        ys = self.y0 + np.arange(ny, dtype=np.float32) * self.step
        gx, gy = np.meshgrid(xs, ys, indexing="ij")
        verts = np.stack([gx, gy, self.h], axis=-1).reshape(-1, 3)
        idx = np.arange(nx * ny).reshape(nx, ny)
        quads = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], axis=-1).reshape(-1, 4)
        me = bpy.data.meshes.new("terrain")
        me.from_pydata(verts.tolist(), [], quads.tolist())
        att = me.attributes.new("pathd", "FLOAT", "POINT")
        att.data.foreach_set("value", self.pd.reshape(-1))
        me.shade_smooth()
        me.materials.append(mat)
        ob = bpy.data.objects.new("terrain", me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


# ---------------------------------------------------------------------------
# Scene assembly
# ---------------------------------------------------------------------------


def link_instance(name: str, me: bpy.types.Mesh, loc: Vector, rot_z: float, scale: float | tuple[float, float, float], tilt: Vector | None = None) -> bpy.types.Object:
    """Linked-duplicate object sharing `me`."""
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    ob.rotation_euler = Euler((tilt.x, tilt.y, rot_z) if tilt else (0, 0, rot_z))
    ob.scale = (scale, scale, scale) if isinstance(scale, float) else scale
    bpy.context.scene.collection.objects.link(ob)
    return ob


def setup_world(scene: bpy.types.Scene, haze: float) -> None:
    """Low-sun multiple-scattering sky plus a thin scattering volume (light shafts)."""
    w = bpy.data.worlds.new("sky")
    w.use_nodes = True
    nt = w.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    sky = node(nt, "ShaderNodeTexSky", sky_type="MULTIPLE_SCATTERING", sun_elevation=math.radians(13), sun_rotation=math.radians(-32), altitude=0.0, air_density=1.1, aerosol_density=1.6, sun_size=math.radians(0.6), sun_intensity=1.0)
    bg = node(nt, "ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 1.6
    out = node(nt, "ShaderNodeOutputWorld")
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    scene.world = w
    # A bounded box, NOT a world volume: a world volume extends to infinity and
    # extinguishes the sky behind it (the whole frame renders black).
    m = bpy.data.materials.new("haze")
    m.use_nodes = True
    mnt = m.node_tree
    for n in list(mnt.nodes):
        mnt.nodes.remove(n)
    vol = node(mnt, "ShaderNodeVolumeScatter")
    vol.inputs["Density"].default_value = haze
    vol.inputs["Anisotropy"].default_value = 0.65
    vol.inputs["Color"].default_value = (1.0, 0.93, 0.8, 1.0)
    mo = node(mnt, "ShaderNodeOutputMaterial")
    mnt.links.new(vol.outputs["Volume"], mo.inputs["Volume"])
    me = bpy.data.meshes.new("haze")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(m)
    box = bpy.data.objects.new("haze_box", me)
    box.location = (0, 62, 20)
    box.scale = (80, 80, 30)
    scene.collection.objects.link(box)


def setup_camera(scene: bpy.types.Scene, terrain: Terrain, override: str = "") -> None:
    """Eye height 1.7 m on the path, looking down it, shallow DOF."""
    cam = bpy.data.cameras.new("cam")
    cam.lens = 38
    cam.dof.use_dof = True
    cam.dof.focus_distance = 11.0
    cam.dof.aperture_fstop = 2.2
    cam.clip_end = 400
    ob = bpy.data.objects.new("cam", cam)
    x, y = path_x(0.0) + 0.3, 0.0
    ob.location = Vector((x, y, terrain.z(x, y) + 1.7))
    tgt = Vector((path_x(26.0), 26.0, terrain.z(path_x(26.0), 26.0) + 1.9))
    ob.rotation_euler = (tgt - ob.location).to_track_quat("-Z", "Y").to_euler()
    if override:  # "x,y,z:tx,ty,tz" in world meters (debug views)
        a, b = (Vector(tuple(float(v) for v in part.split(","))) for part in override.split(":"))
        ob.location = a
        ob.rotation_euler = (b - a).to_track_quat("-Z", "Y").to_euler()
        cam.dof.focus_distance = (b - a).length
    scene.collection.objects.link(ob)
    scene.camera = ob


def configure_render(scene: bpy.types.Scene, res: tuple[int, int], samples: int, out: Path) -> None:
    """Cycles CPU (6 threads), OIDN denoise, AgX."""
    scene.render.engine = "CYCLES"
    cy = scene.cycles
    cy.device = "CPU"
    cy.samples = samples
    cy.use_denoising = True
    cy.denoiser = "OPENIMAGEDENOISE"
    cy.max_bounces = 4
    cy.transparent_max_bounces = 6
    cy.volume_bounces = 1
    cy.adaptive_threshold = 0.04
    cy.sample_clamp_indirect = 6.0
    cy.volume_step_rate = 4.0
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 6
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(out)
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except TypeError as e:
        print("look not set:", str(e)[:120])
    scene.view_settings.exposure = 0.9
    scene.display_settings.display_device = "sRGB"


def dist_path(x: float, y: float) -> float:
    """Distance to the path centerline in x."""
    return abs(x - path_x(y))


def scatter_forest(scene: bpy.types.Scene, terrain: Terrain, out_dir: Path) -> dict[str, int]:
    """Create all assets and place them. Returns instance counts."""
    rng = random.Random(SEED)
    noise.seed_set(SEED + 1)
    atlas_b = make_atlas_image("broad", out_dir)
    atlas_n = make_atlas_image("needle", out_dir)
    bark_oak = bark_material("bark_oak", (0.018, 0.014, 0.011), (0.1, 0.082, 0.062))
    bark_beech = bark_material("bark_beech", (0.04, 0.036, 0.03), (0.13, 0.12, 0.105))
    bark_birch = bark_material("bark_birch", (0.015, 0.014, 0.013), (0.62, 0.6, 0.55), birch=True)
    bark_spruce = bark_material("bark_spruce", (0.025, 0.015, 0.01), (0.11, 0.07, 0.045))
    leaf_b = foliage_material("leaf_broad", atlas_b, 0.45)
    leaf_n = foliage_material("leaf_needle", atlas_n, 0.3)
    plant = foliage_material("plant", None, 0.35)
    specs = tree_specs(1, 3)
    mats = {"oak": [bark_oak, leaf_b], "beech": [bark_beech, leaf_b], "birch": [bark_oak, leaf_b, bark_birch], "spruce": [bark_spruce, leaf_b, bark_birch, leaf_n]}
    tree_meshes: dict[str, list[bpy.types.Mesh]] = {}
    for key, spec in specs.items():
        tree_meshes[key] = [to_mesh(build_tree(spec, 100 * k + i), f"tree_{key}_{i}", mats[key]) for i, k in enumerate(range(2 if key != "spruce" else 2))]
    rock_mat = rock_material()
    rocks = [
        to_mesh(build_rock(1, (1.0, 0.8, 0.7), 1.0), "rock_a", [rock_mat]),
        to_mesh(build_rock(2, (1.3, 0.9, 0.55), 1.2), "rock_b", [rock_mat]),
        to_mesh(build_rock(3, (0.8, 0.8, 0.9), 0.8), "rock_c", [rock_mat]),
        to_mesh(build_rock(4, (1.1, 1.0, 0.45), 1.5), "rock_d", [rock_mat]),
    ]
    ferns = [to_mesh(build_fern(s, f, ln), f"fern_{s}", [plant]) for s, f, ln in ((1, 11, 0.9), (2, 14, 0.7), (3, 9, 1.1))]
    grasses = [to_mesh(build_grass(s, b, h), f"grass_{s}", [plant]) for s, b, h in ((1, 40, 0.26), (2, 28, 0.17))]
    leaf_me = to_mesh(build_leaf_litter(), "litter", [litter_material()])
    log_me = to_mesh(build_log(5, 1), "log", [bark_oak, cut_wood_material()])

    counts = {"tree": 0, "rock": 0, "fern": 0, "grass": 0, "litter": 0, "log": 0}
    tx0, tx1, ty0, ty1 = terrain.x0 + 2, terrain.x0 + (terrain.nx - 1) * terrain.step - 2, 2.0, terrain.y0 + (terrain.ny - 1) * terrain.step - 4

    # Trees: dart throwing with a spacing grid; denser near the path edge, sparser far.
    placed: list[tuple[float, float, float]] = []
    sample: dict[str, tuple[float, float, float]] = {}
    weights = [("oak", 0.3), ("beech", 0.3), ("birch", 0.15), ("spruce", 0.25)]
    for _ in range(9000):
        x, y = rng.uniform(tx0, tx1), rng.uniform(ty0, ty1)
        d = dist_path(x, y)
        if d < (4.2 if y < 14 else 2.6) or terrain.slope(x, y) > 0.55:
            continue
        if noise.noise(Vector((x, y, 0)) / 28) < 0.05 and d < 24:  # clearings
            continue
        rad = 3.4
        if any((x - px) ** 2 + (y - py) ** 2 < (rad + pr) ** 2 for px, py, pr in placed):
            continue
        key = rng.choices([w[0] for w in weights], [w[1] for w in weights])[0]
        sc = rng.uniform(0.75, 1.25)
        link_instance(f"tree_{key}", rng.choice(tree_meshes[key]), Vector((x, y, terrain.z(x, y))), rng.uniform(0, 6.28), sc)
        placed.append((x, y, 0.5 + 1.2 * sc))
        if key not in sample:
            sample[key] = (round(x, 1), round(y, 1), round(terrain.z(x, y), 1))
        counts["tree"] += 1
        if counts["tree"] >= 230:
            break

    def near_scatter(n: int, bias: float, min_d: float, fn: Callable[[float, float], None], max_slope: float = 0.6) -> int:
        """Call fn at n points; bias pulls samples toward the camera/path."""
        c = 0
        for _ in range(n * 6):
            y = rng.uniform(-3, 70) if rng.random() < bias else rng.uniform(-3, ty1)
            x = path_x(y) + rng.gauss(0, 7 if rng.random() < bias else 25)
            if not (tx0 < x < tx1) or dist_path(x, y) < min_d or terrain.slope(x, y) > max_slope:
                continue
            fn(x, y)
            c += 1
            if c >= n:
                break
        return c

    def rock_fn(x: float, y: float) -> None:
        s = rng.choice([0.3, 0.45, 0.7, 1.1, 1.6]) * rng.uniform(0.8, 1.2)
        link_instance("rock", rng.choice(rocks), Vector((x, y, terrain.z(x, y) - 0.12 * s)), rng.uniform(0, 6.28), s)

    counts["rock"] = near_scatter(75, 0.8, 1.6, rock_fn, 0.7)
    # Rock clusters: a hero group beside the path at 14 m.
    for k in range(5):
        y = 13 + rng.uniform(-1.5, 1.5)
        x = path_x(y) + 2.8 + rng.uniform(-0.6, 1.6)
        s = (1.3, 0.6, 0.4, 0.28, 0.2)[k]
        link_instance("rock", rocks[k % 4], Vector((x + k * 0.5, y + k * 0.35, terrain.z(x, y) - 0.1 * s)), rng.uniform(0, 6.28), s)
        counts["rock"] += 1

    def fern_fn(x: float, y: float) -> None:
        s = rng.uniform(0.6, 1.1)
        link_instance("fern", rng.choice(ferns), Vector((x, y, terrain.z(x, y))), rng.uniform(0, 6.28), s)

    def clump_fn(x: float, y: float) -> None:
        for _ in range(rng.randint(2, 5)):
            xx, yy = x + rng.gauss(0, 0.5), y + rng.gauss(0, 0.5)
            if dist_path(xx, yy) < 0.9:
                continue
            link_instance("grass", rng.choice(grasses), Vector((xx, yy, terrain.z(xx, yy))), rng.uniform(0, 6.28), rng.uniform(0.7, 1.4))

    def grass_fn(x: float, y: float) -> None:
        clump_fn(x, y)

    counts["fern"] = near_scatter(520, 0.9, 1.9, fern_fn)
    counts["grass"] = near_scatter(520, 0.9, 1.0, grass_fn)

    def litter_fn(x: float, y: float) -> None:
        link_instance("litter", leaf_me, Vector((x, y, terrain.z(x, y) + 0.012)), rng.uniform(0, 6.28), rng.uniform(0.8, 1.6), Vector((rng.gauss(0, 0.15), rng.gauss(0, 0.15), 0)))

    counts["litter"] = near_scatter(4200, 0.92, 0.7, litter_fn, 0.7)
    # Fallen log beside the path at 8 m, plus one further out.
    for y, off, rot in ((7.5, 3.3, 0.5), (24, -4.5, 2.6)):
        x = path_x(y) + off
        z0 = terrain.z(x, y)
        ob = link_instance("log", log_me, Vector((x, y, z0 + 0.22)), rot, 1.0)
        ob.rotation_euler = Euler((0.0, math.atan2(terrain.z(x + 1, y) - terrain.z(x - 1, y), 2) * 0.5, rot))
        counts["log"] += 1
    print("SAMPLES", sample, "logs at y=7.5 and 24")
    return counts


def build_forest(out_dir: Path, cam: str = "") -> tuple[bpy.types.Scene, dict[str, int], Terrain]:
    """Whole render scene."""
    clear_scene()
    scene = bpy.context.scene
    terrain = Terrain(-70, 70, -8, 135, 0.35)
    terrain.to_object(ground_material())
    counts = scatter_forest(scene, terrain, out_dir)
    setup_world(scene, 0.0016)
    setup_camera(scene, terrain, cam)
    return scene, counts, terrain


# ---------------------------------------------------------------------------
# Game-export proof: one small patch, baked to Principled + image textures
# ---------------------------------------------------------------------------


def smart_uv(ob: bpy.types.Object) -> None:
    """Smart UV project `ob` (needs edit mode, so a context override)."""
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.01)
    bpy.ops.object.mode_set(mode="OBJECT")


def bake_to_image(ob: bpy.types.Object, mat: bpy.types.Material, kind: str, size: int, path: Path) -> bpy.types.Image:
    """Bake `kind` (DIFFUSE color or NORMAL) of `mat` on `ob` into a saved image."""
    scene = bpy.context.scene
    img = bpy.data.images.new(f"{mat.name}_{kind.lower()}", size, size, alpha=False)
    img.colorspace_settings.name = "sRGB" if kind == "DIFFUSE" else "Non-Color"
    nt = mat.node_tree
    tex = node(nt, "ShaderNodeTexImage", image=img)
    nt.nodes.active = tex
    bk = scene.render.bake
    bk.margin = 8
    bk.margin_type = "EXTEND"
    bk.use_selected_to_active = False
    bk.use_pass_direct = bk.use_pass_indirect = False
    bk.use_pass_color = True
    bk.normal_space = "TANGENT"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    if kind == "DIFFUSE":
        res = bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"})
    else:
        res = bpy.ops.object.bake(type="NORMAL")
    assert res == {"FINISHED"}, res
    nt.nodes.remove(tex)
    img.filepath_raw = str(path)
    img.file_format = "PNG"
    img.save()
    img.pack()
    return img


def baked_material(name: str, color: bpy.types.Image, normal: bpy.types.Image | None, rough: float) -> bpy.types.Material:
    """Plain glTF-friendly Principled: base color image, optional normal map."""
    m, nt, bsdf = new_material(name)
    ct = node(nt, "ShaderNodeTexImage", image=color)
    nt.links.new(ct.outputs["Color"], bsdf.inputs["Base Color"])
    if normal is not None:
        nm = node(nt, "ShaderNodeNormalMap", space="TANGENT", uv_map="UVMap")
        nt_ = node(nt, "ShaderNodeTexImage", image=normal)
        nt.links.new(nt_.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = rough
    return m


def split_by_material(me: bpy.types.Mesh, keep: set[int], name: str) -> bpy.types.Mesh:
    """Copy of `me` containing only faces whose material index is in `keep`."""
    bm = bmesh.new()
    bm.from_mesh(me)
    drop = [f for f in bm.faces if f.material_index not in keep]
    bmesh.ops.delete(bm, geom=drop, context="FACES")
    for v in [v for v in bm.verts if not v.link_faces]:
        bm.verts.remove(v)
    out = bpy.data.meshes.new(name)
    bm.to_mesh(out)
    bm.free()
    return out


def glb_patch_alpha(path: Path, mask_materials: set[str]) -> None:
    """Rewrite materials in a GLB to alphaMode MASK (cutoff 0.5) by name."""
    data = path.read_bytes()
    jlen, _ = struct.unpack_from("<II", data, 12)
    js = json.loads(data[20 : 20 + jlen])
    for m in js.get("materials", []):
        if m.get("name") in mask_materials:
            m["alphaMode"] = "MASK"
            m["alphaCutoff"] = 0.5
            m["doubleSided"] = True
    blob = json.dumps(js, separators=(",", ":")).encode()
    blob += b" " * (-len(blob) % 4)
    rest = data[20 + jlen :]
    total = 12 + 8 + len(blob) + len(rest)
    path.write_bytes(data[:8] + struct.pack("<I", total) + struct.pack("<II", len(blob), 0x4E4F534A) + blob + rest)


def export_patch(out_dir: Path) -> dict[str, object]:
    """Build the patch, bake, export GLB; return stats."""
    clear_scene()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 6
    tex_dir = out_dir / "patch_tex"
    tex_dir.mkdir(parents=True, exist_ok=True)
    atlas = make_atlas_image("broad", out_dir)
    # Ground tile 8x8 m, 32x32 quads, planar UV (0..1 over the tile).
    n = 33
    xs = (np.arange(n) / (n - 1) - 0.5) * 8
    noise.seed_set(SEED)
    gz = np.array([[0.25 * noise.noise(Vector((x / 4, y / 4, 0))) for y in xs] for x in xs], np.float32)
    gx, gy = np.meshgrid(xs, xs, indexing="ij")
    idx = np.arange(n * n).reshape(n, n)
    quads = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], axis=-1).reshape(-1, 4)
    me = bpy.data.meshes.new("ground_tile")
    me.from_pydata(np.stack([gx, gy, gz], -1).reshape(-1, 3).tolist(), [], quads.tolist())
    pd = me.attributes.new("pathd", "FLOAT", "POINT")
    pd.data.foreach_set("value", np.abs(gx + 2.8).reshape(-1))  # path along x=-2.8
    me.shade_smooth()
    uvl = me.uv_layers.new(name="UVMap")
    vi = np.zeros(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", vi)
    uv = np.stack([(gx.reshape(-1)[vi] / 8 + 0.5), (gy.reshape(-1)[vi] / 8 + 0.5)], -1)
    uvl.data.foreach_set("uv", uv.astype(np.float32).ravel())
    gmat = ground_material()
    me.materials.append(gmat)
    ground = bpy.data.objects.new("ground_tile", me)
    scene.collection.objects.link(ground)
    # Beech (half-density LOD) + rock.
    spec = tree_specs(1, 3)["beech"]
    bark = bark_material("bark_beech", (0.04, 0.036, 0.03), (0.13, 0.12, 0.105))
    leaf = foliage_material("leaf_broad", atlas, 0.45)
    full = to_mesh(build_tree(spec, 200, lod=0.45), "beech_full", [bark, leaf])
    trunk_me = split_by_material(full, {0}, "beech_trunk")
    trunk_me.materials.append(bark)
    leaf_me = split_by_material(full, {1}, "beech_leaves")
    leaf_me.materials.append(leaf)
    rmat = rock_material()
    rock_me = to_mesh(build_rock(2, (1.3, 0.9, 0.55), 1.2), "rock_b", [rmat])
    objs: list[bpy.types.Object] = [ground]
    trunk = bpy.data.objects.new("beech_trunk", trunk_me)
    leaves = bpy.data.objects.new("beech_leaves", leaf_me)
    rock = bpy.data.objects.new("rock", rock_me)
    for o, loc in ((trunk, (0, 0, 0)), (leaves, (0, 0, 0)), (rock, (2.5, -1.5, 0.0))):
        o.location = loc
        scene.collection.objects.link(o)
    smart_uv(trunk)
    smart_uv(rock)
    # Bake procedural -> images.
    bark_c = bake_to_image(trunk, bark, "DIFFUSE", 1024, tex_dir / "bark_color.png")
    bark_n = bake_to_image(trunk, bark, "NORMAL", 1024, tex_dir / "bark_normal.png")
    rock_c = bake_to_image(rock, rmat, "DIFFUSE", 1024, tex_dir / "rock_color.png")
    rock_n = bake_to_image(rock, rmat, "NORMAL", 1024, tex_dir / "rock_normal.png")
    gr_c = bake_to_image(ground, gmat, "DIFFUSE", 1024, tex_dir / "ground_color.png")
    gr_n = bake_to_image(ground, gmat, "NORMAL", 1024, tex_dir / "ground_normal.png")
    trunk.data.materials[0] = baked_material("bark", bark_c, bark_n, 0.9)
    rock.data.materials[0] = baked_material("rock", rock_c, rock_n, 0.85)
    ground.data.materials[0] = baked_material("ground", gr_c, gr_n, 0.95)
    # Leaves: atlas as base color + alpha, flat Principled.
    lm, lnt, lb = new_material("leaf")
    lt = node(lnt, "ShaderNodeTexImage", image=atlas)
    lnt.links.new(lt.outputs["Color"], lb.inputs["Base Color"])
    lnt.links.new(lt.outputs["Alpha"], lb.inputs["Alpha"])
    lb.inputs["Roughness"].default_value = 0.6
    leaf_me.materials[0] = lm
    # A second tree and rock as linked duplicates (shared meshes).
    objs += [trunk, leaves, rock]
    for nm, me_, loc, rz, sc in (("beech_trunk", trunk_me, (-1.2, 2.2, 0), 1.9, 0.85), ("beech_leaves", leaf_me, (-1.2, 2.2, 0), 1.9, 0.85), ("rock", rock_me, (-2.0, -2.8, 0.0), 0.8, 0.5)):
        o = bpy.data.objects.new(nm + ".dup", me_)
        o.location, o.rotation_euler, o.scale = loc, (0, 0, rz), (sc, sc, sc)
        scene.collection.objects.link(o)
        objs.append(o)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    path = out_dir / "forest_patch.glb"
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_tangents=False, export_cameras=False, export_lights=False, export_animations=False, export_gpu_instances=False)
    glb_patch_alpha(path, {"leaf"})
    unique = {"ground": tris(me), "trunk": tris(trunk_me), "leaves": tris(leaf_me), "rock": tris(rock_me)}
    total = unique["ground"] + 2 * (unique["trunk"] + unique["leaves"]) + 2 * unique["rock"]
    return {"unique_tris": unique, "scene_tris_with_instances": total, "glb_bytes": path.stat().st_size, "glb": str(path)}


# ---------------------------------------------------------------------------


def main() -> None:
    """Entry point: parse args after `--`, build, render or export."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="/tmp/forest-test")
    ap.add_argument("--final", action="store_true")
    ap.add_argument("--export", action="store_true")
    ap.add_argument("--quick", action="store_true", help="tiny 8-sample debug render")
    ap.add_argument("--cam", default="", help="debug camera 'x,y,z:tx,ty,tz'")
    ap.add_argument("--no-render", action="store_true")
    ap.add_argument("--save-blend", action="store_true")
    a = ap.parse_args(argv)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    if a.export:
        print("EXPORT", json.dumps(export_patch(out)))
        return
    scene, counts, _ = build_forest(out, a.cam)
    all_tris = sum(tris(ob.data) for ob in bpy.data.objects if ob.type == "MESH")
    print("COUNTS", counts, "scene tris (with instances):", all_tris)
    if a.save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(out / "forest.blend"))
    if a.no_render:
        return
    res, samples, name = ((1920, 1080), 128, "forest_final.png") if a.final else ((960, 540), 32, "forest_preview.png")
    if a.quick:
        res, samples, name = (480, 270), 12, "forest_quick.png"
    configure_render(scene, res, samples, out / name)
    bpy.ops.render.render(write_still=True)
    print("WROTE", out / name)


if __name__ == "__main__":
    main()
