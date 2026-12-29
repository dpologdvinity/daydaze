"""Benchmark #4: glazed ceramic mug with coffee (Blender 5.3, headless).

Decision (decide.py / acquire.py search, 2026-12-02): BUILD. `decide.py "coffee mug"`
returned a coffee TABLE, `"ceramic mug"` a plant pot; `acquire.py search mug|teacup`
found no mug model (only the 40k-tri Poly Haven tea_set_01, no coffee). A mug is a
spun profile plus a swept handle, so there is nothing to kitbash.

References (never committed; Wikimedia Commons, read as pixels only):
  - s1  "1982 Mug Masahiro-Mori.jpg"  CC BY 3.0, clean white glazed mugs, side view
        (left mug is the silhouette reference; scale: body diameter assumed 80 mm)
  - r3  "White Ceramic Mug Filled With Coffee Beside Coffee Beans (43087322071).jpg"
        CC0, top-down crema/foam colors
  - r1  "Black-and-white-coffee-cup-mug (23698833853) (cropped).jpg" CC0, stoneware
        glaze/unglazed foot, liquid surface from above

Units: meters, Z up, handle toward +X, origin at the base center.

Usage (after `--`):
  --stage ref     only used through ref_check.py (`build_for_ref`)
  --stage ship    high -> bake -> low GLB + QA inputs   (writes /tmp/benchmark/mug/ship)
  --stage render  beauty / top-down / close-up with lookdev.studio('product')
  --quality draft|review|final   (render stage)
"""

from __future__ import annotations

import math
import sys
from pathlib import Path
from typing import Any

import bmesh
import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "art" / "lib"))
sys.path.insert(0, str(ROOT / "art" / "lib" / "blender"))

from blender.recipes import common as c  # noqa: E402

# Scratch root for bakes and renders (outside the repo, never committed).
OUT = Path("/tmp/benchmark/mug")
WORLD_STRENGTH, STRIP_W, RING_EMIT, WIDE_W = 0.22, 45.0, 20.0, 30.0  # lookdev product world scale; key strip-box watts (tuned against the photo)

# ---- dimensions (m) --------------------------------------------------------
R = 0.0404  # outer radius at the belly (calibration: 80.8 mm body width in the s1 photo)
H = 0.0865  # height; ratio from the side photo (IoU-tuned)
# Ceramic wall thickness in meters.
WALL = 0.0042
FLOOR_Z = 0.0095  # inside floor height
COFFEE_Z = H - 0.0125  # liquid level, 12.5 mm below the rim
# Spin segments around the axis for the high-poly (bake source) and the game meshes.
SEG_HIGH, SEG_LOW = 128, 96


def _arc(cx: float, cz: float, r: float, a0: float, a1: float, n: int) -> list[tuple[float, float]]:
    """Points on an arc, angles in degrees (0 = +r direction, 90 = +z)."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def mug_profile(n: int) -> list[tuple[float, float]]:
    """Closed-section (r, z) profile of the cup shell, axis bottom -> outside -> rim -> inside -> axis."""
    rf = 0.0025  # tight foot corner (the photo's base corner is nearly sharp)
    p: list[tuple[float, float]] = [(0.0, 0.0017), (0.0305, 0.0017), (0.0310, 0.0), (R - rf, 0.0)]
    p += _arc(R - rf, rf, rf, -90, 0, n)  # foot corner
    p += [(R + 0.0006, 0.030), (R + 0.0005, 0.060), (R - 0.0001, H - WALL / 2)]
    p += _arc(R - WALL / 2, H - WALL / 2, WALL / 2, 0, 180, n)  # rolled rim
    rc = 0.0055
    p += [(R - WALL, H - WALL / 2 - 0.001), (R - WALL, FLOOR_Z + rc)]
    p += _arc(R - WALL - rc, FLOOR_Z + rc, rc, 0, -90, n)  # inner floor fillet
    p += [(0.0, FLOOR_Z)]
    return p


def mug_profile_low() -> list[tuple[float, float]]:
    """Game profile: no underside, no hidden floor (the coffee covers it): 8 edges, spun at 96 segments."""
    rf = 0.0025
    p = [(0.0310, 0.0)] + _arc(R - rf, rf, rf, -90, 0, 2)
    p += [(R - 0.0001, H - WALL / 2)] + _arc(R - WALL / 2, H - WALL / 2, WALL / 2, 0, 180, 4)[1:]
    p += [(R - WALL, COFFEE_Z - 0.002)]
    return p


def spin(profile: list[tuple[float, float]], seg: int, name: str) -> bpy.types.Object:
    """Spin an (r, z) profile 360 degrees about Z with bmesh and return a smooth-shaded object."""
    bm = bmesh.new()
    vs = [bm.verts.new((r, 0.0, z)) for r, z in profile]
    for a, b in zip(vs, vs[1:], strict=False):
        bm.edges.new((a, b))
    bmesh.ops.spin(bm, geom=list(bm.verts) + list(bm.edges), cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=seg, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    return ob


def _catmull(pts: np.ndarray, per: int) -> np.ndarray:
    """Open Catmull-Rom spline through pts (n,2) with `per` samples per span."""
    p = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    out = []
    for i in range(1, len(p) - 2):
        for t in np.linspace(0, 1, per, endpoint=False):
            out.append(0.5 * ((2 * p[i]) + (-p[i - 1] + p[i + 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t * t + (-p[i - 1] + 3 * p[i] - 3 * p[i + 1] + p[i + 2]) * t**3))
    out.append(p[-2])
    return np.array(out)


# handle centerline (x, z) in mm, from the upper joint around the D and back to the lower joint
HANDLE_MM = [(38.0, 70.5), (47.0, 70.5), (57.5, 68.7), (64.8, 62.0), (67.3, 50.0), (66.8, 38.5), (62.5, 29.0), (54.0, 24.2), (44.5, 23.0), (38.0, 23.6)]


def handle(seg_path: int, seg_ring: int, name: str = "mug_handle") -> bpy.types.Object:
    """Swept elliptical tube (thick radially a, wide across the cup b) along the D-shaped centerline."""
    pts = np.array(HANDLE_MM) / 1000.0
    path = _catmull(pts, seg_path)
    a_r, b_y = 0.0033, 0.0062  # semi-axes: in-plane (radial) and across (Y)
    bm = bmesh.new()
    rings = []
    for i, q in enumerate(path):
        t = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
        t = t / np.linalg.norm(t)
        n = np.array([-t[1], t[0]])  # in-plane normal
        # taper: slightly slimmer at the middle, swelling into the joints
        k = 0.92 + 0.08 * abs(math.cos(math.pi * i / (len(path) - 1)))
        ring = []
        for j in range(seg_ring):
            th = math.tau * j / seg_ring
            x = q[0] + a_r * k * math.cos(th) * n[0]
            z = q[1] + a_r * k * math.cos(th) * n[1]
            ring.append(bm.verts.new((x, b_y * k * math.sin(th), z)))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:], strict=False):
        for j in range(seg_ring):
            bm.faces.new((r0[j], r0[(j + 1) % seg_ring], r1[(j + 1) % seg_ring], r1[j]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    return ob


def liquid(seg: int, name: str = "mug_coffee", low: bool = False) -> bpy.types.Object:
    """Coffee as a spun volume: flat surface, meniscus rim, sides tucked inside the cup wall.

    `low` keeps only the visible top (flat disc + 2-step meniscus): the sides and underside never show.
    """
    ri = R - WALL - 0.00005
    zl = COFFEE_Z
    flat_n, men_n = (1, 2) if low else (6, 6)
    prof: list[tuple[float, float]] = [(0.0, zl)]
    prof += [((ri - 0.0026) * i / flat_n, zl) for i in range(1, flat_n + 1)]
    prof += [(ri - 0.0026 + 0.0026 * (k / men_n), zl + 0.0013 * (k / men_n) ** 2.2) for k in range(1, men_n + 1)]
    if not low:
        prof += [(ri, zl - 0.004), (ri - 0.003, zl - 0.0045), (0.0, zl - 0.0045)]
    return spin(prof, seg, name)


# ---- materials -------------------------------------------------------------


def ceramic_material(name: str = "mug_glaze") -> bpy.types.Material:
    """Glazed stoneware: white-ish gloss glaze over a speckled body, unglazed dark foot ring.

    Three scales of variation: macro glaze thickness (noise -> roughness/tint), mid
    speckle (Voronoi), fine orange peel on the coat. The foot (z < 4 mm) is bare clay.
    """
    mat = c.new_material(name)
    nt = mat.node_tree
    b = c.principled(mat)
    tc = c.add(nt, "ShaderNodeTexCoord", -1600, 0)
    mp = c.add(nt, "ShaderNodeMapping", -1400, 0)
    c.link(nt, tc.outputs["Object"], mp.inputs["Vector"])
    # macro: glaze thickness
    macro = c.add(nt, "ShaderNodeTexNoise", -1100, 300)
    c.set_in(macro, Scale=22.0, Detail=4.0, Roughness=0.55)
    c.link(nt, mp.outputs["Vector"], macro.inputs["Vector"])
    # speckle: iron flecks
    spk = c.add(nt, "ShaderNodeTexVoronoi", -1100, 0)
    c.set_in(spk, Scale=900.0, Randomness=1.0)
    c.link(nt, mp.outputs["Vector"], spk.inputs["Vector"])
    spk_mask = c.ramp(nt, [(0.0, c.gray(1.0)), (0.035, c.gray(0.0))], -850, 0)
    c.link(nt, c.out(spk, "Distance"), spk_mask.inputs["Fac"])
    spk_gate = c.ramp(nt, [(0.55, c.gray(0.0)), (0.75, c.gray(1.0))], -850, 150)
    c.link(nt, c.out(macro, "Fac"), spk_gate.inputs["Fac"])
    spk_final = c.math_node(nt, "MULTIPLY", c.out(spk_mask, "Color"), c.out(spk_gate, "Color"), -650, 0)
    # glaze color: slightly cool white, thicker pools a touch bluer-grey
    glaze = c.ramp(nt, [(0.3, c.hexc("c3cfd0")), (0.7, c.hexc("b4c3c6"))], -850, 400)
    c.link(nt, c.out(macro, "Fac"), glaze.inputs["Fac"])
    flecks = c.mix_color(nt, c.out(glaze, "Color"), c.hexc("6b5a4c"), c.out(spk_final, "Value"), x=-450, y=250)
    # unglazed foot: bare clay below ~4 mm, soft transition
    sep = c.add(nt, "ShaderNodeSeparateXYZ", -1100, -300)
    c.link(nt, tc.outputs["Object"], sep.inputs["Vector"])
    foot = c.ramp(nt, [(0.0035, c.gray(1.0)), (0.0052, c.gray(0.0))], -850, -300)
    c.link(nt, c.out(sep, "Z"), foot.inputs["Fac"])
    clay = c.mix_color(nt, c.out(flecks, "Result"), c.hexc("8c7762"), c.out(foot, "Color"), x=-250, y=200)
    c.link(nt, c.out(clay, "Result"), b.inputs["Base Color"])
    # roughness: glaze 0.06-0.14 by thickness, clay 0.75
    rg = c.ramp(nt, [(0.3, c.gray(0.02)), (0.7, c.gray(0.09))], -850, -50)
    c.link(nt, c.out(macro, "Fac"), rg.inputs["Fac"])
    rmix = c.mix_color(nt, c.out(rg, "Color"), c.gray(0.8), c.out(foot, "Color"), x=-250, y=-50)
    c.link(nt, c.out(rmix, "Result"), b.inputs["Roughness"])
    c.set_in(b, Metallic=0.0, IOR=1.5, Coat_Weight=1.0, Coat_Roughness=0.01, Coat_IOR=1.5)
    # orange peel on the coat only
    peel = c.add(nt, "ShaderNodeTexNoise", -1100, -600)
    c.set_in(peel, Scale=420.0, Detail=2.0, Roughness=0.5)
    c.link(nt, mp.outputs["Vector"], peel.inputs["Vector"])
    bp = c.bump(nt, c.out(peel, "Fac"), 0.25, 0.001, x=-250, y=-500)
    c.link(nt, c.out(bp, "Normal"), b.inputs["Coat Normal"])
    # hand-thrown rings: faint horizontal bands (period ~7 mm) wobbled by noise, on the base normal (under the glaze)
    wv = c.add(nt, "ShaderNodeTexWave", -1100, -900, wave_type="BANDS", bands_direction="Z", wave_profile="SIN")
    c.set_in(wv, Scale=140.0, Distortion=3.0, Detail=1.0)
    c.link(nt, mp.outputs["Vector"], wv.inputs["Vector"])
    bp2 = c.bump(nt, c.out(wv, "Fac"), 0.05, 0.0006, x=-250, y=-700)
    c.link(nt, c.out(bp2, "Normal"), b.inputs["Normal"])
    return mat


def coffee_material(name: str = "mug_coffee") -> bpy.types.Material:
    """Opaque dark coffee: glossy dark center, crema/foam ring at the wall, bubbles near the edge.

    glTF has no refraction, so the same node graph is baked into base color + roughness.
    Radial distance comes from Object-space X/Y so the crema follows the cup wall.
    """
    mat = c.new_material(name)
    nt = mat.node_tree
    b = c.principled(mat)
    tc = c.add(nt, "ShaderNodeTexCoord", -1800, 0)
    sep = c.add(nt, "ShaderNodeSeparateXYZ", -1600, 0)
    c.link(nt, tc.outputs["Object"], sep.inputs["Vector"])
    sq = c.add(nt, "ShaderNodeVectorMath", -1400, 0, operation="LENGTH")
    xy = c.add(nt, "ShaderNodeCombineXYZ", -1500, -150)
    c.link(nt, c.out(sep, "X"), xy.inputs["X"])
    c.link(nt, c.out(sep, "Y"), xy.inputs["Y"])
    c.link(nt, xy.outputs["Vector"], sq.inputs[0])
    rad = c.out(sq, "Value")
    # warp the radius with noise so the foam edge is wobbly, never a perfect ring
    warp_in = c.add(nt, "ShaderNodeTexNoise", -1400, 250)
    c.set_in(warp_in, Scale=70.0, Detail=3.0, Roughness=0.6)
    c.link(nt, tc.outputs["Object"], warp_in.inputs["Vector"])
    r2 = c.math_node(nt, "ADD", rad, c.math_node(nt, "MULTIPLY", c.math_node(nt, "SUBTRACT", c.out(warp_in, "Fac"), 0.5, -1300, 250).outputs[0], 0.008, -1200, 250).outputs[0], -1000, 100)
    ring = c.ramp(nt, [(0.0255, c.gray(0.0)), (0.0345, c.gray(1.0))], -800, 100)  # wall at ~0.0357
    c.link(nt, c.out(r2, "Value"), ring.inputs["Fac"])
    # bubbles: two Voronoi layers (~2 mm and ~0.8 mm cells); each cell draws a random radius from its own
    # random color, and only about half the cells keep a bubble, so sizes vary and there is no dot grid.
    near = c.ramp(nt, [(0.0262, c.gray(0.0)), (0.0350, c.gray(1.0))], -800, -250)
    c.link(nt, c.out(r2, "Value"), near.inputs["Fac"])
    layers = []
    for k, (sc, wgt) in enumerate(((500.0, 1.0), (1300.0, 0.7))):
        vor = c.add(nt, "ShaderNodeTexVoronoi", -1500, -250 - 250 * k)
        c.set_in(vor, Scale=sc, Randomness=1.0)
        c.link(nt, tc.outputs["Object"], vor.inputs["Vector"])
        sp = c.add(nt, "ShaderNodeSeparateColor", -1300, -250 - 250 * k)
        c.link(nt, vor.outputs["Color"], sp.inputs["Color"])
        rad_c = c.math_node(nt, "MULTIPLY_ADD", c.out(sp, "Red"), 0.45, -1100, -250 - 250 * k)
        rad_c.inputs[2].default_value = 0.06  # bubble radius 0.06..0.51 of the cell
        keep = c.math_node(nt, "GREATER_THAN", c.out(sp, "Green"), 0.35 + 0.25 * k, -1100, -400 - 250 * k)
        gap = c.math_node(nt, "SUBTRACT", rad_c.outputs[0], c.out(vor, "Distance"), -900, -250 - 250 * k, clamp=True)
        dome_k = c.math_node(nt, "MULTIPLY", c.math_node(nt, "MULTIPLY", gap.outputs[0], 8.0, -750, -250 - 250 * k, clamp=True).outputs[0], keep.outputs[0], -600, -250 - 250 * k)
        layers.append(c.math_node(nt, "MULTIPLY", dome_k.outputs[0], wgt, -450, -250 - 250 * k))
    cell = c.math_node(nt, "MAXIMUM", layers[0].outputs[0], layers[1].outputs[0], -300, -300)
    bub = c.math_node(nt, "MULTIPLY", cell.outputs[0], c.out(near, "Color"), -150, -300)
    # centre film: soft low-contrast swirls of thin crema over the dark liquid
    patch = c.add(nt, "ShaderNodeTexNoise", -1300, -500)
    c.set_in(patch, Scale=55.0, Detail=4.0, Roughness=0.6, Distortion=0.4)
    c.link(nt, tc.outputs["Object"], patch.inputs["Vector"])
    patch_m = c.ramp(nt, [(0.5, c.gray(0.0)), (0.75, c.gray(0.22))], -1050, -500)
    c.link(nt, c.out(patch, "Fac"), patch_m.inputs["Fac"])
    fine = c.add(nt, "ShaderNodeTexNoise", -1300, -750)  # fine foam mottling inside the crema
    c.set_in(fine, Scale=600.0, Detail=3.0, Roughness=0.6)
    c.link(nt, tc.outputs["Object"], fine.inputs["Vector"])
    mott = c.math_node(nt, "MULTIPLY", c.out(ring, "Color"), c.math_node(nt, "SUBTRACT", c.out(fine, "Fac"), 0.5, -1100, -750).outputs[0], -950, -750)
    ring2 = c.math_node(nt, "ADD", c.out(ring, "Color"), c.math_node(nt, "MULTIPLY", mott.outputs[0], 0.5, -800, -750).outputs[0], -650, -700, clamp=True)
    film = c.math_node(nt, "MAXIMUM", c.out(ring2, "Value"), c.out(patch_m, "Color"), -450, -50)
    # colors: brewed coffee (dark red-brown), caramel crema, pale bubble walls
    col1 = c.mix_color(nt, c.hexc("1d0e06"), c.hexc("a2703e"), c.out(film, "Value"), x=-250, y=100)
    col2 = c.mix_color(nt, c.out(col1, "Result"), c.hexc("d8aa78"), c.math_node(nt, "MULTIPLY", c.out(bub, "Value"), 0.4, -150, 0).outputs[0], x=-50, y=100)
    wall = c.ramp(nt, [(0.0350, c.gray(0.0)), (0.0357, c.gray(0.75))], -300, 400)  # coffee stain line at the wall
    c.link(nt, c.out(r2, "Value"), wall.inputs["Fac"])
    col3 = c.mix_color(nt, c.out(col2, "Result"), c.hexc("2a1608"), c.out(wall, "Color"), x=150, y=100)
    c.link(nt, c.out(col3, "Result"), b.inputs["Base Color"])
    # gloss: bare liquid 0.02, crema 0.25 rougher
    rg = c.math_node(nt, "ADD", 0.02, c.math_node(nt, "MULTIPLY", c.out(film, "Value"), 0.25, -250, -150).outputs[0], -50, -150)
    c.link(nt, c.out(rg, "Value"), b.inputs["Roughness"])
    # bubbles bulge: dome-shaped height from the cell distance, near the wall only
    bp = c.bump(nt, c.out(bub, "Value"), 0.8, 0.0004, x=-250, y=-350)
    c.link(nt, c.out(bp, "Normal"), b.inputs["Normal"])
    c.set_in(b, Metallic=0.0, IOR=1.33, Coat_Weight=0.0, Specular_IOR_Level=0.6)
    return mat


# ---- scene assembly --------------------------------------------------------


def build_high() -> dict[str, bpy.types.Object]:
    """High-poly beauty objects with materials: shell, handle, coffee."""
    shell = spin(mug_profile(10), SEG_HIGH, "mug_body")
    hnd = handle(40, 24)
    cof = liquid(SEG_HIGH)
    glaze = ceramic_material()
    for ob in (shell, hnd):
        ob.data.materials.append(glaze)
    if _argv().get("coffee", "own") == "recipe":
        from blender.recipes import ceramic_liquid

        cof.data.materials.append(ceramic_liquid.make_coffee_material(seed=3, roast=0.55, scale_m=0.1))
    else:
        cof.data.materials.append(coffee_material())
    return {"body": shell, "handle": hnd, "coffee": cof}


def build_for_ref() -> None:
    """ref_check hook: ceramic silhouette parts only (coffee is hidden inside the cup)."""
    shell = spin(mug_profile(10), SEG_HIGH, "mug_body")
    handle(40, 24)
    shell.data.materials.clear()


def tri_count(ob: bpy.types.Object) -> int:
    """Triangle count of a mesh object (ngons counted as fans)."""
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def _unwrap(ob: bpy.types.Object, smooth_deg: float = 40.0) -> None:
    """Triangulate and smart-project `ob` (non-overlapping packed UVs), then smooth by angle."""
    from bake_pipeline import smooth_by_angle

    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.quads_convert_to_tris(quad_method="BEAUTY")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004)
    bpy.ops.uv.pack_islands(rotate=True, margin=0.004)
    bpy.ops.object.mode_set(mode="OBJECT")
    smooth_by_angle(ob, math.radians(smooth_deg))


def build_low() -> tuple[bpy.types.Object, bpy.types.Object]:
    """Game meshes: (ceramic shell + handle, coffee top). Separate objects so each gets its own full 1024 maps."""
    parts = [spin(mug_profile_low(), SEG_LOW, "low_body"), handle(3, 8, "low_handle")]
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    cer = bpy.context.view_layer.objects.active
    cer.name = cer.data.name = "mug_low"
    cof = liquid(SEG_LOW, "coffee_low", low=True)
    _unwrap(cer)
    _unwrap(cof, 12.0)  # keep the flat liquid disc flat: smoothing across the 27 degree meniscus tilted its normals (radial streaks)
    return cer, cof


def ship(size: int = 1024) -> dict[str, Any]:
    """High -> bake (ceramic and coffee each to its own 1024 set) -> 2-material GLB -> optimize -> QA."""
    import subprocess

    from bake_pipeline import bake_high_to_low
    from export_pipeline import export_glb

    out = OUT / "ship"
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    high = build_high()
    cer, cof = build_low()
    r1 = bake_high_to_low([high["body"], high["handle"]], cer, size, str(out), maps=("base", "normal", "orm"), name="mug", extrusion=0.003, max_ray_distance=0.009)
    r2 = bake_high_to_low([high["coffee"]], cof, size, str(out), maps=("base", "orm"), name="coffee", extrusion=0.003, max_ray_distance=0.009)
    print("BAKE", r1["stats"], r2["stats"])
    info = export_glb([cer, cof], str(out / "mug.glb"))
    q = subprocess.run(["node", str(ROOT / "art/lib/blender/qa_glb.mjs"), info["optimized"], "--max-tris", "3000", "--max-materials", "3"], cwd=ROOT, capture_output=True, text=True, check=False)
    print(q.stdout[-1500:], q.stderr[-300:])
    return {"tris": tri_count(cer) + tri_count(cof), "materials": 2, "info": info, "qa_rc": q.returncode, "qa": q.stdout[-600:]}


def _camera(loc: tuple[float, float, float], target: tuple[float, float, float], lens: float, fstop: float | None = None) -> bpy.types.Object:
    """Add and activate a camera aimed at `target` (meters); optional depth of field focused there."""
    from mathutils import Vector

    cam_d = bpy.data.cameras.new("cam")
    cam_d.lens, cam_d.clip_start, cam_d.clip_end = lens, 0.005, 5.0
    cam = bpy.data.objects.new("cam", cam_d)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = loc
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
    if fstop:
        cam_d.dof.use_dof, cam_d.dof.aperture_fstop = True, fstop
        cam_d.dof.focus_distance = (Vector(target) - cam.location).length
    bpy.context.scene.camera = cam
    return cam


def _floor() -> bpy.types.Object:
    """Large satin-grey tabletop so the reflections have something to land on."""
    bpy.ops.mesh.primitive_plane_add(size=2.0, location=(0, 0, -0.0002))
    fl = bpy.context.active_object
    m = c.new_material("floor")
    c.set_in(c.principled(m), Base_Color=c.hexc("8d8880"), Roughness=0.45)
    fl.data.materials.append(m)
    return fl


def render(which: str, quality: str) -> None:
    """Beauty / top-down / close-up renders of the `high` procedural mug or the shipped `game` GLB."""
    import fast_preview as fp
    import lookdev

    bpy.ops.wm.read_factory_settings(use_empty=True)
    if which == "game":
        bpy.ops.import_scene.gltf(filepath=str(OUT / "ship" / "mug.opt.glb"))
    else:
        build_high()
    floor = _floor()
    sc = bpy.context.scene
    sc.render.film_transparent = False
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.exposure = -0.7  # white glaze: photo mean L* is 69; appearance.py flagged +21 L* at exposure 0
    lookdev.studio(sc, "product", strength=WORLD_STRENGTH, ambient=0.4)
    sc.render.resolution_x, sc.render.resolution_y = 1200, 900
    # two soft boxes on top of the product world: a tall strip (left) for the vertical glaze highlight, a rim light (right-back)
    from mathutils import Vector

    for nm, loc, energy, size in (("strip", (-0.40, -0.30, 0.22), STRIP_W, 0.25), ("rim", (0.35, 0.30, 0.25), STRIP_W / 3, 0.25)):
        ld = bpy.data.lights.new(nm, "AREA")
        ld.energy, ld.size = energy, size
        lo = bpy.data.objects.new(nm, ld)
        sc.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 0.045)) - lo.location).to_track_quat("-Z", "Y").to_euler()
    # ring light above the cup, hidden from the camera: it shows up as a ring-shaped reflection on the rim and the coffee
    from parts import torus_ring

    ringl = torus_ring(0.10, 0.006, 64, 10, (0.0, -0.03, 0.13), "ring_light")
    rm_ = c.new_material("ring_emit")
    rn = rm_.node_tree
    for n_ in list(rn.nodes):
        rn.nodes.remove(n_)
    em = c.add(rn, "ShaderNodeEmission", 0, 0)
    em.inputs["Strength"].default_value = RING_EMIT
    outn = c.add(rn, "ShaderNodeOutputMaterial", 200, 0)
    c.link(rn, em.outputs["Emission"], outn.inputs["Surface"])
    ringl.data.materials.append(rm_)
    ringl.visible_camera = False
    ringl.visible_shadow = False
    wide = bpy.data.lights.new("wide", "AREA")  # broad soft highlight band on the glaze, left side
    wide.energy, wide.size, wide.size_y, wide.shape = WIDE_W, 0.7, 0.25, "RECTANGLE"
    wo = bpy.data.objects.new("wide", wide)
    sc.collection.objects.link(wo)
    wo.location = (-0.55, -0.15, 0.12)
    wo.rotation_euler = (Vector((0, 0, 0.045)) - wo.location).to_track_quat("-Z", "Y").to_euler()
    tgt_side = Vector((0.012, 0.0, 0.043))
    views = {
        "side": (tuple(tgt_side + Vector((0, -0.60 * math.cos(math.radians(8)), 0.60 * math.sin(math.radians(8))))), tuple(tgt_side), 85.0, None),
        "beauty": ((0.20, -0.30, 0.17), (0.006, 0.0, 0.040), 85.0, None),
        "top": ((0.012, -0.045, 0.30), (0.0, 0.0, 0.070), 85.0, None),
        "close": ((0.0, -0.150, 0.205), (0.0, -0.005, 0.074), 85.0, 22.0),
    }
    only = [v for v in _argv().get("views", "").split(",") if v]
    for name, (loc, tgt, lens, fs) in views.items():
        if only and name not in only:
            continue
        floor.hide_render = name == "side"  # the side render's alpha is the model mask
        cam = _camera(loc, tgt, lens, fs)
        sc.render.film_transparent = name == "side"  # alpha = model mask for appearance.py
        fp.apply_fast_preview(sc, quality)
        sc.render.resolution_x, sc.render.resolution_y = 1200, 900
        wall = fp.timed_render(sc, OUT / f"{which}_{name}_{quality}.png", quality)
        print(f"RENDER {which} {name} {quality} {wall:.0f}s")
        bpy.data.objects.remove(cam)


def _argv() -> dict[str, str]:
    a = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    return {a[i].lstrip("-"): a[i + 1] for i in range(0, len(a) - 1, 2)}


if __name__ == "__main__":
    args: dict[str, Any] = _argv()
    if args.get("stage") == "ship":
        print("SHIP", ship(int(args.get("size", 1024))))
    elif args.get("stage") == "render":
        render(args.get("which", "high"), args.get("quality", "draft"))
