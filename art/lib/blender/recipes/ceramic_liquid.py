"""Recipe: glazed ceramic and a coffee surface (Blender 5.3).

Ceramic = near-white base with thickness noise (glaze pools slightly darker),
sparse iron speckle (Voronoi, thresholded), faint throwing rings (Wave bands
along Object Z as bump), a tight clear coat with a little orange peel on the
Coat Normal, and an unglazed rough foot below `foot_height` (Object Z).
Coffee = radial crema: distance from the object's Z axis, wobbled by noise so the
ring is never a clean circle, irregular Voronoi bubbles whose size varies with a
second noise (no regular dot grid), a soft glossy film and a bubble dome bump.
Glass-like liquids cannot ship in glTF (no refraction in the bake): bake the
surface as base color + roughness + normal, which is what these do. White glaze
needs weak light: lookdev.studio strength 0.2-0.35 (see blender-reference-matching).
Frequencies assume a ~1 m object; pass `scale_m` for small ones (a mug: 0.1).
"""

from __future__ import annotations

import bpy

from . import common as c


def make_ceramic_material(color: str = "f3f1ea", seed: int = 1, foot_height: float = 0.0, speckle: float = 0.3,
                          scale_m: float = 1.0) -> bpy.types.Material:
    """Glazed ceramic; `foot_height` (meters, Object Z) > 0 leaves the bottom unglazed; `speckle` 0..1."""
    if not 0.0 <= speckle <= 1.0:
        raise ValueError("speckle must be within 0..1")
    mat = c.new_material(f"ceramic_{color}_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    v = c.coords(nt, seed, scale_m=scale_m)

    thick = c.add(nt, "ShaderNodeTexNoise", -900, 300)
    c.set_in(thick, Scale=3.0, Detail=3.0, Roughness=0.5)
    c.link(nt, v, thick.inputs["Vector"])
    rgb = c.hexc(color)
    pool = c.ramp(nt, [(0.3, rgb), (0.7, (rgb[0] * 0.93, rgb[1] * 0.93, rgb[2] * 0.95, 1.0))], -600, 300)
    c.link(nt, c.out(thick, "Fac"), pool.inputs["Fac"])
    col = c.out(pool, "Color")
    if speckle > 0:
        vor = c.add(nt, "ShaderNodeTexVoronoi", -900, 0, feature="F1")
        c.set_in(vor, Scale=260.0, Randomness=1.0)
        c.link(nt, v, vor.inputs["Vector"])
        dots = c.ramp(nt, [(0.0, c.gray(1.0)), (0.035 + 0.02 * speckle, c.gray(0.0))], -600, 0)
        c.link(nt, c.out(vor, "Distance"), dots.inputs["Fac"])
        gate = c.add(nt, "ShaderNodeTexNoise", -900, -250)  # speckle only in patches, never a regular field
        c.set_in(gate, Scale=6.0, Detail=1.0)
        c.link(nt, v, gate.inputs["Vector"])
        gr = c.ramp(nt, [(0.45, c.gray(0.0)), (0.6, c.gray(speckle))], -600, -250)
        c.link(nt, c.out(gate, "Fac"), gr.inputs["Fac"])
        amount = c.mix_color(nt, c.out(dots, "Color"), c.gray(0.0), c.out(gr, "Color"), "MULTIPLY", -350, -100)
        col = c.out(c.mix_color(nt, col, (0.25, 0.14, 0.08, 1.0), c.out(amount, "Result_Color"), "MIX", -150, 250), "Result_Color")
    rough: c.Socket | float = 0.1
    if foot_height > 0:
        sep = c.add(nt, "ShaderNodeSeparateXYZ", -900, -500)
        c.link(nt, v, sep.inputs["Vector"])  # Mapping scaled by 1/scale_m, so compare in the same units
        z = c.math_node(nt, "LESS_THAN", c.out(sep, "Z"), (foot_height + 0.0) / scale_m + c.seed_offset(seed).z, x=-700, y=-500)
        foot = c.mix_color(nt, col, (0.62, 0.5, 0.38, 1.0), z.outputs[0], "MIX", 50, 250)
        col = c.out(foot, "Result_Color")
        rough = c.out(c.mix_color(nt, c.gray(0.1), c.gray(0.9), z.outputs[0], "MIX", 50, 100), "Result_Color")
    c.link(nt, col, bsdf.inputs["Base Color"])
    if isinstance(rough, float):
        bsdf.inputs["Roughness"].default_value = rough
    else:
        c.link(nt, rough, bsdf.inputs["Roughness"])
    # faint throwing rings + glaze orange peel on the coat
    sepz = c.add(nt, "ShaderNodeSeparateXYZ", -900, -750)
    c.link(nt, v, sepz.inputs["Vector"])
    wave = c.add(nt, "ShaderNodeTexWave", -700, -750, wave_type="BANDS", bands_direction="Z")
    c.set_in(wave, Scale=60.0, Distortion=2.0, Detail=1.0)
    c.link(nt, v, wave.inputs["Vector"])
    ring = c.bump(nt, c.out(wave, "Fac"), 0.04, 0.0005 * scale_m, x=-450, y=-750)
    c.link(nt, ring.outputs["Normal"], bsdf.inputs["Normal"])
    peel = c.add(nt, "ShaderNodeTexNoise", -700, -1000)
    c.set_in(peel, Scale=420.0, Detail=1.0)
    c.link(nt, v, peel.inputs["Vector"])
    pb = c.bump(nt, c.out(peel, "Fac"), 0.03, 0.0003 * scale_m, x=-450, y=-1000)
    c.link(nt, pb.outputs["Normal"], bsdf.inputs["Coat Normal"])
    c.set_in(bsdf, Coat_Weight=0.8, Coat_Roughness=0.03, Specular_IOR_Level=0.5)
    return mat


def make_coffee_material(seed: int = 1, roast: float = 0.5, scale_m: float = 1.0) -> bpy.types.Material:
    """Coffee surface seen from above: crema ring, irregular bubbles, glossy film. `roast` 0 light .. 1 dark."""
    if not 0.0 <= roast <= 1.0:
        raise ValueError("roast must be within 0..1")
    mat = c.new_material(f"coffee_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    v = c.coords(nt, seed, scale_m=scale_m)

    wob = c.add(nt, "ShaderNodeTexNoise", -1100, 400)
    c.set_in(wob, Scale=2.5, Detail=3.0, Roughness=0.55)
    c.link(nt, v, wob.inputs["Vector"])
    sep = c.add(nt, "ShaderNodeSeparateXYZ", -1100, 150)
    c.link(nt, v, sep.inputs["Vector"])
    ix, iy = c.math_node(nt, "POWER", c.out(sep, "X"), 2.0, x=-900, y=200), c.math_node(nt, "POWER", c.out(sep, "Y"), 2.0, x=-900, y=100)
    rad = c.math_node(nt, "SQRT", c.math_node(nt, "ADD", ix.outputs[0], iy.outputs[0], x=-750, y=150).outputs[0], x=-600, y=150)
    # radius is in the (scaled) mapping space; subtract noise so the rim wobbles
    wr = c.math_node(nt, "SUBTRACT", rad.outputs[0], c.math_node(nt, "MULTIPLY", c.out(wob, "Fac"), 0.25, x=-750, y=350).outputs[0], x=-450, y=200)
    dark, light = (0.07 + 0.05 * (1 - roast), 0.035, 0.015, 1.0), (0.55 - 0.2 * roast, 0.32 - 0.1 * roast, 0.14, 1.0)
    crema = c.ramp(nt, [(0.1, dark), (0.5, (0.2, 0.1, 0.045, 1.0)), (0.85, light)], -200, 300)
    c.link(nt, wr.outputs[0], crema.inputs["Fac"])

    bub = c.add(nt, "ShaderNodeTexVoronoi", -1100, -200, feature="F1")
    c.set_in(bub, Scale=70.0, Randomness=1.0)
    c.link(nt, v, bub.inputs["Vector"])
    size = c.add(nt, "ShaderNodeTexNoise", -1100, -450)  # varies the bubble size so there is no dot grid
    c.set_in(size, Scale=9.0, Detail=1.0)
    c.link(nt, v, size.inputs["Vector"])
    thr = c.math_node(nt, "MULTIPLY_ADD", c.out(size, "Fac"), 0.18, x=-850, y=-450)
    thr.inputs[2].default_value = 0.02
    gap = c.math_node(nt, "SUBTRACT", thr.outputs[0], c.out(bub, "Distance"), x=-650, y=-300, clamp=True)
    dome = c.math_node(nt, "SQRT", c.math_node(nt, "MULTIPLY", gap.outputs[0], 6.0, x=-500, y=-300, clamp=True).outputs[0], x=-350, y=-300)
    base = c.mix_color(nt, c.out(crema, "Color"), (0.5, 0.33, 0.18, 1.0), c.math_node(nt, "MULTIPLY", dome.outputs[0], 0.5, x=-350, y=-100).outputs[0], "MIX", 0, 250)
    c.link(nt, c.out(base, "Result_Color"), bsdf.inputs["Base Color"])
    c.set_in(bsdf, Roughness=0.12, Specular_IOR_Level=0.6, Coat_Weight=0.3, Coat_Roughness=0.05)
    b = c.bump(nt, dome.outputs[0], 0.5, 0.0015 * scale_m, x=250, y=-100)
    c.link(nt, b.outputs["Normal"], bsdf.inputs["Normal"])
    return mat
