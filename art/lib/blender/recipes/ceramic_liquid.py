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


def make_coffee_material(seed: int = 1, roast: float = 0.5, scale_m: float = 1.0, radius_m: float | None = None) -> bpy.types.Material:
    """Coffee surface seen from above. `roast` 0 light .. 1 dark; `radius_m` = liquid radius (default 0.36 * scale_m).

    Promoted from the mug benchmark build: radius comes from Object X/Y (not the seeded Mapping, which offsets
    the axis) divided by `radius_m`, so every ramp is in 0..1 of the cup radius. Dark liquid center with soft
    thin-crema swirls, a wobbly crema ring, a dark stain line at the wall, and two Voronoi bubble layers whose
    radius and keep/skip come from each cell's random color (irregular sizes, no dot grid, no regular ring).
    Bake with a low mesh smoothed by only ~12 degrees (smooth_by_angle) so the flat disc shows no radial streaks.
    """
    if not 0.0 <= roast <= 1.0:
        raise ValueError("roast must be within 0..1")
    if radius_m is None:
        radius_m = 0.36 * scale_m
    if radius_m <= 0:
        raise ValueError("radius_m must be > 0")
    mat = c.new_material(f"coffee_{seed}")
    nt = mat.node_tree
    b = c.principled(mat)
    v = c.coords(nt, seed, scale_m=scale_m)  # seeded + scaled: for noise/voronoi only, NOT for the radius
    tc = c.add(nt, "ShaderNodeTexCoord", -1800, 600)
    xy = c.add(nt, "ShaderNodeVectorMath", -1600, 600, operation="MULTIPLY")
    xy.inputs[1].default_value = (1 / radius_m, 1 / radius_m, 0.0)  # drops Z, normalizes to the cup radius
    c.link(nt, tc.outputs["Object"], xy.inputs[0])
    rad = c.out(c.add(nt, "ShaderNodeVectorMath", -1400, 600, operation="LENGTH"), "Value")
    c.link(nt, xy.outputs["Vector"], rad.node.inputs[0])
    # tex frequencies below are per ~0.1 m object (mapping multiplies by 1 / scale_m)
    warp = c.add(nt, "ShaderNodeTexNoise", -1400, 250)
    c.set_in(warp, Scale=7.0, Detail=3.0, Roughness=0.6)
    c.link(nt, v, warp.inputs["Vector"])
    r2 = c.math_node(nt, "ADD", rad, c.math_node(nt, "MULTIPLY", c.math_node(nt, "SUBTRACT", c.out(warp, "Fac"), 0.5, -1300, 250).outputs[0], 0.22, -1200, 250).outputs[0], -1000, 100)
    ring = c.ramp(nt, [(0.71, c.gray(0.0)), (0.97, c.gray(1.0))], -800, 100)
    c.link(nt, c.out(r2, "Value"), ring.inputs["Fac"])
    near = c.ramp(nt, [(0.73, c.gray(0.0)), (0.98, c.gray(1.0))], -800, -250)  # bubbles gather near the wall
    c.link(nt, c.out(r2, "Value"), near.inputs["Fac"])
    layers = []
    for k, (sc, wgt) in enumerate(((50.0, 1.0), (130.0, 0.7))):
        vor = c.add(nt, "ShaderNodeTexVoronoi", -1500, -250 - 250 * k)
        c.set_in(vor, Scale=sc, Randomness=1.0)
        c.link(nt, v, vor.inputs["Vector"])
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
    # center film: soft low-contrast swirls of thin crema over the dark liquid
    patch = c.add(nt, "ShaderNodeTexNoise", -1300, -500)
    c.set_in(patch, Scale=5.5, Detail=4.0, Roughness=0.6, Distortion=0.4)
    c.link(nt, v, patch.inputs["Vector"])
    patch_m = c.ramp(nt, [(0.5, c.gray(0.0)), (0.75, c.gray(0.22))], -1050, -500)
    c.link(nt, c.out(patch, "Fac"), patch_m.inputs["Fac"])
    fine = c.add(nt, "ShaderNodeTexNoise", -1300, -750)  # fine foam mottling inside the crema
    c.set_in(fine, Scale=60.0, Detail=3.0, Roughness=0.6)
    c.link(nt, v, fine.inputs["Vector"])
    mott = c.math_node(nt, "MULTIPLY", c.out(ring, "Color"), c.math_node(nt, "SUBTRACT", c.out(fine, "Fac"), 0.5, -1100, -750).outputs[0], -950, -750)
    ring2 = c.math_node(nt, "ADD", c.out(ring, "Color"), c.math_node(nt, "MULTIPLY", mott.outputs[0], 0.5, -800, -750).outputs[0], -650, -700, clamp=True)
    film = c.math_node(nt, "MAXIMUM", c.out(ring2, "Value"), c.out(patch_m, "Color"), -450, -50)
    # roast shifts the liquid and crema colors: 0 light (caramel) .. 1 dark
    liquid = tuple(a + (d - a) * roast for a, d in zip(c.hexc("2a1408"), c.hexc("120904")))
    crema = tuple(a + (d - a) * roast for a, d in zip(c.hexc("b27c48"), c.hexc("8c5c32")))
    col1 = c.mix_color(nt, liquid, crema, c.out(film, "Value"), x=-250, y=100)
    col2 = c.mix_color(nt, c.out(col1, "Result"), c.hexc("d8aa78"), c.math_node(nt, "MULTIPLY", c.out(bub, "Value"), 0.4, -150, 0).outputs[0], x=-50, y=100)
    wall = c.ramp(nt, [(0.98, c.gray(0.0)), (1.0, c.gray(0.75))], -300, 400)  # coffee stain line at the wall
    c.link(nt, c.out(r2, "Value"), wall.inputs["Fac"])
    col3 = c.mix_color(nt, c.out(col2, "Result"), c.hexc("2a1608"), c.out(wall, "Color"), x=150, y=100)
    c.link(nt, c.out(col3, "Result"), b.inputs["Base Color"])
    # gloss: bare liquid 0.02, crema up to 0.27 rougher
    rg = c.math_node(nt, "ADD", 0.02, c.math_node(nt, "MULTIPLY", c.out(film, "Value"), 0.25, -250, -150).outputs[0], -50, -150)
    c.link(nt, c.out(rg, "Value"), b.inputs["Roughness"])
    bp = c.bump(nt, c.out(bub, "Value"), 0.8, 0.004 * scale_m, x=-250, y=-350)  # bubbles bulge near the wall
    c.link(nt, c.out(bp, "Normal"), b.inputs["Normal"])
    c.set_in(b, Metallic=0.0, IOR=1.33, Coat_Weight=0.0, Specular_IOR_Level=0.6)
    return mat
