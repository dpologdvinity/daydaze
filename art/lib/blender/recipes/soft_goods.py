"""Recipe: knit upper, foam midsole and ribbed rubber outsole (Blender 5.3).

Knit = rows of V-stitches: a row sine along Object Z and a stitch sine along X
whose phase flips every row; the product is height for bump and darkens the
gaps. Foam = off-white, very rough, fine Voronoi pores plus a soft noise bump.
Rubber = near-black, rough, with parallel tread ribs (a sine along Object Y)
broken up by noise so they wear unevenly. For a perforated mesh upper use
`plastic.make_mesh_fabric`. All take `scale_m` (object size in meters): a shoe
is ~0.3, a 20 mm strap 0.02. Grain must span 8+ px at the bake size.
"""

from __future__ import annotations

import math

import bpy

from . import common as c


def make_knit_material(color: str = "d8d8d4", stitch_m: float = 0.0015, seed: int = 1) -> bpy.types.Material:
    """Knit fabric with stitch pitch `stitch_m` meters (absolute, Object space)."""
    if stitch_m <= 0:
        raise ValueError("stitch_m must be positive")
    mat = c.new_material(f"knit_{color}_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    sep = c.add(nt, "ShaderNodeSeparateXYZ", -1100, 0)
    c.link(nt, c.coords(nt, seed), sep.inputs["Vector"])
    k = 2 * math.pi / stitch_m
    row = c.math_node(nt, "SINE", c.math_node(nt, "MULTIPLY", c.out(sep, "Z"), k, x=-950, y=150).outputs[0], x=-800, y=150)
    flip = c.math_node(nt, "SIGN", row.outputs[0], x=-650, y=250)  # +1/-1 per half row: alternate stitch phase
    phase = c.math_node(nt, "MULTIPLY", flip.outputs[0], math.pi / 2, x=-500, y=250)
    xk = c.math_node(nt, "MULTIPLY", c.out(sep, "X"), k * 0.8, x=-950, y=-100)
    col = c.math_node(nt, "SINE", c.math_node(nt, "ADD", xk.outputs[0], phase.outputs[0], x=-650, y=-100).outputs[0], x=-500, y=-100)
    h = c.math_node(nt, "MULTIPLY_ADD", c.math_node(nt, "MULTIPLY", row.outputs[0], col.outputs[0], x=-350, y=0).outputs[0], 0.5, x=-200, y=0)
    h.inputs[2].default_value = 0.5
    rgb = c.hexc(color)
    ramp = c.ramp(nt, [(0.0, (rgb[0] * 0.45, rgb[1] * 0.45, rgb[2] * 0.45, 1.0)), (1.0, rgb)], 0, 150)
    c.link(nt, h.outputs[0], ramp.inputs["Fac"])
    c.link(nt, c.out(ramp, "Color"), bsdf.inputs["Base Color"])
    b = c.bump(nt, h.outputs[0], 0.7, stitch_m * 0.5, x=250, y=-100)
    c.link(nt, b.outputs["Normal"], bsdf.inputs["Normal"])
    c.set_in(bsdf, Roughness=0.9, Sheen_Weight=0.6, Sheen_Roughness=0.5)
    return mat


def make_foam_material(color: str = "ece9e1", seed: int = 1, scale_m: float = 1.0) -> bpy.types.Material:
    """EVA/PU foam midsole: matte, fine pores, soft surface wobble."""
    mat = c.new_material(f"foam_{color}_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    v = c.coords(nt, seed, scale_m=scale_m)
    pores = c.add(nt, "ShaderNodeTexVoronoi", -900, 100, feature="F1")
    c.set_in(pores, Scale=900.0, Randomness=1.0)
    c.link(nt, v, pores.inputs["Vector"])
    pr = c.ramp(nt, [(0.0, c.gray(0.0)), (0.25, c.gray(1.0))], -600, 100)
    c.link(nt, c.out(pores, "Distance"), pr.inputs["Fac"])
    soft = c.add(nt, "ShaderNodeTexNoise", -900, -200)
    c.set_in(soft, Scale=40.0, Detail=3.0)
    c.link(nt, v, soft.inputs["Vector"])
    rgb = c.hexc(color)
    base = c.mix_color(nt, (rgb[0] * 0.9, rgb[1] * 0.9, rgb[2] * 0.9, 1.0), rgb, c.out(pr, "Color"), "MIX", -250, 200)
    c.link(nt, c.out(base, "Result_Color"), bsdf.inputs["Base Color"])
    h = c.mix_color(nt, c.out(pr, "Color"), c.out(soft, "Fac"), 0.5, "MIX", -250, -100)
    b = c.bump(nt, c.out(h, "Result_Color"), 0.25, 0.001 * scale_m, x=0, y=-100)
    c.link(nt, b.outputs["Normal"], bsdf.inputs["Normal"])
    c.set_in(bsdf, Roughness=0.88, Specular_IOR_Level=0.2)
    return mat


def make_rubber_material(color: str = "151515", rib_pitch_m: float = 0.004, seed: int = 1, scale_m: float = 1.0) -> bpy.types.Material:
    """Outsole rubber with tread ribs along Object X (pitch `rib_pitch_m`, absolute meters), worn unevenly."""
    if rib_pitch_m <= 0:
        raise ValueError("rib_pitch_m must be positive")
    mat = c.new_material(f"rubber_{color}_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    v = c.coords(nt, seed, scale_m=scale_m)
    sep = c.add(nt, "ShaderNodeSeparateXYZ", -1100, 200)
    c.link(nt, c.coords(nt, seed + 1), sep.inputs["Vector"])
    ribs = c.math_node(nt, "SINE", c.math_node(nt, "MULTIPLY", c.out(sep, "Y"), 2 * math.pi / rib_pitch_m, x=-950, y=200).outputs[0], x=-800, y=200)
    rr = c.ramp(nt, [(0.4, c.gray(0.0)), (0.6, c.gray(1.0))], -600, 200)
    c.link(nt, c.math_node(nt, "MULTIPLY_ADD", ribs.outputs[0], 0.5, x=-700, y=300).outputs[0], rr.inputs["Fac"])
    wear = c.add(nt, "ShaderNodeTexNoise", -900, -100)
    c.set_in(wear, Scale=12.0, Detail=4.0)
    c.link(nt, v, wear.inputs["Vector"])
    grain = c.add(nt, "ShaderNodeTexNoise", -900, -350)
    c.set_in(grain, Scale=500.0, Detail=1.0)
    c.link(nt, v, grain.inputs["Vector"])
    mixh = c.mix_color(nt, c.out(rr, "Color"), c.out(wear, "Fac"), 0.35, "MIX", -300, 100)
    rgb = c.hexc(color)
    col = c.mix_color(nt, rgb, (rgb[0] * 2.2, rgb[1] * 2.2, rgb[2] * 2.2, 1.0), c.out(wear, "Fac"), "MIX", -300, 350)
    c.link(nt, c.out(col, "Result_Color"), bsdf.inputs["Base Color"])
    b = c.bump(nt, c.out(mixh, "Result_Color"), 0.6, rib_pitch_m * 0.3, x=0, y=100)
    c.link(nt, b.outputs["Normal"], bsdf.inputs["Normal"])
    gb = c.bump(nt, c.out(grain, "Fac"), 0.1, 0.0005 * scale_m, normal=b.outputs["Normal"], x=250, y=100)
    c.link(nt, gb.outputs["Normal"], bsdf.inputs["Normal"])
    c.set_in(bsdf, Roughness=0.82, Specular_IOR_Level=0.3)
    return mat
