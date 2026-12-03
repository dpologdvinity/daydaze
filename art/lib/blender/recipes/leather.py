"""Recipe: leather and woven fabric (Blender 5.3).

Leather = Voronoi *distance to edge* (pebble creases) whose input vector is
warped with fine noise so the cells are irregular; the same ramp feeds base
color (crease = darker), roughness (crease = rougher) and bump (0.15). Large
soft folds are a stretched noise bump layered on top. Fabric = two sine Wave
bands (warp and weft) chosen per-cell by a Checker for the over/under plain
weave, plus fuzz noise, sheen and a velvety high base roughness.
Both use Object coordinates; apply object scale first.
"""

from __future__ import annotations

import math

import bpy

from . import common as c


def make_leather_material(seed: int = 1, color: str = "6b3a1e", grain_scale: float = 28.0, folds: float = 0.5) -> bpy.types.Material:
    """Pebbled leather; `color` is an sRGB hex, `folds` 0..1 scales the soft wrinkles."""
    mat = c.new_material(f"leather_{color}_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    base = c.coords(nt, seed, scale=(1, 1, 1))

    # Warp the Voronoi lookup with high-frequency noise (tutorial's linear-light trick).
    warp = c.add(nt, "ShaderNodeTexNoise", -1000, 400)
    c.set_in(warp, Scale=180.0, Detail=2.0)
    c.link(nt, base, warp.inputs["Vector"])
    vwarp = c.add(nt, "ShaderNodeMix", -800, 400, data_type="VECTOR", blend_type="MIX")
    c.link(nt, base, c.inp(vwarp, "A_Vector"))
    c.link(nt, c.out(warp, "Color"), c.inp(vwarp, "B_Vector"))
    c.inp(vwarp, "Factor_Float").default_value = 0.02
    vor = c.add(nt, "ShaderNodeTexVoronoi", -600, 400, feature="DISTANCE_TO_EDGE")
    c.set_in(vor, Scale=grain_scale, Randomness=1.0)
    c.link(nt, c.out(vwarp, "Result_Vector"), vor.inputs["Vector"])

    rgb = c.hexc(color)
    dark = (rgb[0] * 0.35, rgb[1] * 0.35, rgb[2] * 0.35, 1.0)
    cr = c.ramp(nt, [(0.0, dark), (0.45, rgb)], -350, 400)
    c.link(nt, c.out(vor, "Distance"), cr.inputs["Fac"])
    rr = c.ramp(nt, [(0.0, c.gray(0.75)), (0.5, c.gray(0.42))], -350, 150)
    c.link(nt, c.out(vor, "Distance"), rr.inputs["Fac"])
    c.link(nt, c.out(cr, "Color"), bsdf.inputs["Base Color"])
    c.link(nt, c.out(rr, "Color"), bsdf.inputs["Roughness"])

    height = c.out(cr, "Color")
    gv = c.add(nt, "ShaderNodeRGBToBW", -100, 400)
    c.link(nt, height, gv.inputs["Color"])
    b1 = c.bump(nt, gv.outputs[0], 0.35, 0.004, x=100, y=300)
    if folds > 0:
        fv = c.coords(nt, seed + 4, scale=(1.0, 0.4, 1.0))
        fn = c.add(nt, "ShaderNodeTexNoise", -600, -100)
        c.set_in(fn, Scale=2.2, Detail=3.0, Roughness=0.5)
        c.link(nt, fv, fn.inputs["Vector"])
        fr = c.ramp(nt, [(0.35, c.gray(0.0)), (0.65, c.gray(1.0))], -350, -100)
        c.link(nt, c.out(fn, "Fac"), fr.inputs["Fac"])
        b2 = c.bump(nt, c.out(fr, "Color"), 0.6 * folds, 0.05, normal=b1.outputs["Normal"], x=300, y=300)
        c.link(nt, b2.outputs["Normal"], bsdf.inputs["Normal"])
    else:
        c.link(nt, b1.outputs["Normal"], bsdf.inputs["Normal"])
    c.set_in(bsdf, Specular_IOR_Level=0.5, Sheen_Weight=0.15, Sheen_Roughness=0.5)
    return mat


def make_fabric_material(seed: int = 1, color: str = "2f4a7a", threads_per_unit: float = 120.0, sheen: float = 0.8) -> bpy.types.Material:
    """Plain-weave cloth. `threads_per_unit` is threads per Blender unit (meter)."""
    mat = c.new_material(f"fabric_{color}_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    n = threads_per_unit
    uv = c.coords(nt, seed, scale=(1, 1, 1))
    # Warp threads run along X (bands vary in Y); weft the reverse. Sine bands: period 2*pi/scale.
    sep = c.add(nt, "ShaderNodeSeparateXYZ", -1100, 0)
    c.link(nt, uv, sep.inputs["Vector"])
    cm = c.math_node
    wy = cm(nt, "SINE", cm(nt, "MULTIPLY", c.out(sep, "Y"), 2 * math.pi * n, x=-950, y=200).outputs[0], x=-800, y=200)
    wx = cm(nt, "SINE", cm(nt, "MULTIPLY", c.out(sep, "X"), 2 * math.pi * n, x=-950, y=-100).outputs[0], x=-800, y=-100)
    chk = c.add(nt, "ShaderNodeTexChecker", -950, -400)
    c.set_in(chk, Scale=n * 0.5)
    c.link(nt, uv, chk.inputs["Vector"])
    # over/under: warp thread on checker color 1 cells, weft on the others
    over = c.add(nt, "ShaderNodeMix", -600, 0, data_type="FLOAT")
    c.link(nt, c.out(chk, "Fac"), c.inp(over, "Factor_Float"))
    c.link(nt, wy.outputs[0], c.inp(over, "A_Float"))
    c.link(nt, wx.outputs[0], c.inp(over, "B_Float"))
    thread = c.math_node(nt, "MULTIPLY_ADD", c.out(over, "Result_Float"), 0.5, x=-400, y=0)
    thread.inputs[2].default_value = 0.5
    # Fuzz/irregularity so the weave isn't a perfect lattice
    fz = c.add(nt, "ShaderNodeTexNoise", -950, -650)
    c.set_in(fz, Scale=n * 3, Detail=4.0)
    c.link(nt, uv, fz.inputs["Vector"])
    rgb = c.hexc(color)
    ramp = c.ramp(nt, [(0.0, (rgb[0] * 0.3, rgb[1] * 0.3, rgb[2] * 0.3, 1)), (1.0, rgb)], -200, 100)
    c.link(nt, thread.outputs[0], ramp.inputs["Fac"])
    fzr = c.ramp(nt, [(0.35, c.gray(0.0)), (0.65, c.gray(0.5))], -200, -300)
    c.link(nt, c.out(fz, "Fac"), fzr.inputs["Fac"])
    col = c.mix_color(nt, c.out(ramp, "Color"), c.gray(0.6), c.out(fzr, "Color"), "MULTIPLY", 50, 100)
    c.link(nt, c.out(col, "Result_Color"), bsdf.inputs["Base Color"])
    bm = c.bump(nt, thread.outputs[0], 0.6, 0.002, x=250, y=-100)
    c.link(nt, bm.outputs["Normal"], bsdf.inputs["Normal"])
    c.set_in(bsdf, Roughness=0.85, Sheen_Weight=sheen, Sheen_Roughness=0.4, Specular_IOR_Level=0.2)
    return mat


def build_cushion(name: str = "cushion", size: float = 1.0) -> bpy.types.Object:
    """Plump pillow: a flat box, subdivided and inflated by a Subsurf, scale applied."""
    bpy.ops.mesh.primitive_cube_add(size=size)
    o = bpy.context.active_object
    o.name = name
    o.scale = (1, 1, 0.35)
    bpy.ops.object.transform_apply(scale=True)
    m = o.modifiers.new("Sub", "SUBSURF")
    m.levels = m.render_levels = 3
    bpy.ops.object.shade_smooth()
    return o
