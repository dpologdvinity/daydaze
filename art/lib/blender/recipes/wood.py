"""Recipe: procedural wood with rings, fibers, knots and wear (Blender 5.3).

Chain (all bakeable into Principled inputs): stretched Object coords -> Wave
(RINGS, SAW profile) with its own distortion = annual rings -> ramp species
colors; a very stretched fine noise = fibers/pores that modulate color,
roughness and bump; Voronoi F1 threshold = knots; Bevel-vs-normal edge mask =
worn, paler edges. The plank must run along the object's local X axis.
"""

from __future__ import annotations

import bpy

from . import common as c

# species -> (light hex, dark hex, ring scale, base roughness)
SPECIES: dict[str, tuple[str, str, float, float]] = {
    "oak": ("b98d56", "6a4524", 7.0, 0.55),
    "walnut": ("6b4a33", "2b1a10", 6.0, 0.5),
    "pine": ("e0b673", "b0763a", 9.0, 0.6),
    "cherry": ("b4623e", "6e301a", 5.0, 0.5),
    "ebony": ("3a2c24", "130d0a", 12.0, 0.45),
}
FINISHES = ("raw", "oiled", "varnished")


def make_wood_material(seed: int = 1, species: str = "oak", finish: str = "oiled", knots: bool = True, wear: float = 0.5) -> bpy.types.Material:
    """Build a wood material. Raises ValueError on an unknown species/finish."""
    if species not in SPECIES:
        raise ValueError(f"unknown species {species!r}; choose from {sorted(SPECIES)}")
    if finish not in FINISHES:
        raise ValueError(f"unknown finish {finish!r}; choose from {FINISHES}")
    light, dark, ring_scale, rough0 = SPECIES[species]
    mat = c.new_material(f"wood_{species}_{finish}_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)

    # Rings: coords shifted so the ring center sits outside the plank (flat-sawn arcs).
    base_v = c.coords(nt, seed, scale=(0.25, 1, 1))
    # Domain warp: low-frequency noise nudges the coordinates so rings wander
    # instead of forming ruler-straight stripes (the #1 fake-wood tell).
    warp = c.add(nt, "ShaderNodeTexNoise", -1100, 500)
    c.set_in(warp, Scale=1.6, Detail=3.0, Roughness=0.6)
    c.link(nt, base_v, warp.inputs["Vector"])
    wadd = c.add(nt, "ShaderNodeVectorMath", -1050, 380, operation="MULTIPLY_ADD")
    c.link(nt, c.out(warp, "Color"), wadd.inputs[0])
    wadd.inputs[1].default_value = (0.5, 0.5, 0.5)
    c.link(nt, base_v, wadd.inputs[2])
    ring_v = wadd.outputs[0]
    wave = c.add(nt, "ShaderNodeTexWave", -1000, 300, wave_type="RINGS", rings_direction="X", wave_profile="SAW")
    c.set_in(wave, Scale=ring_scale * 1.5, Distortion=6.0, Detail=4.0, Detail_Scale=1.5, Detail_Roughness=0.6)
    c.link(nt, ring_v, wave.inputs["Vector"])

    # Fibers: extremely stretched noise along the grain.
    fib_v = c.coords(nt, seed + 7, scale=(0.02, 1.0, 1.0))
    fib = c.add(nt, "ShaderNodeTexNoise", -1000, 0, noise_dimensions="3D")
    c.set_in(fib, Scale=140.0, Detail=6.0, Roughness=0.7)
    c.link(nt, fib_v, fib.inputs["Vector"])

    # Low-frequency tone variation between boards/regions.
    tone_v = c.coords(nt, seed + 13, scale=(0.3, 1, 1))
    tone = c.add(nt, "ShaderNodeTexNoise", -1000, -300)
    c.set_in(tone, Scale=2.0, Detail=2.0)
    c.link(nt, tone_v, tone.inputs["Vector"])

    col_ramp = c.ramp(nt, [(0.0, c.hexc(light)), (0.45, c.hexc(light)), (0.85, c.hexc(dark)), (1.0, c.hexc(dark))], -700, 300)
    c.link(nt, wave.outputs["Fac"], col_ramp.inputs["Fac"])
    # Fibers darken pores a little; tone shifts brightness.
    fib_col = c.mix_color(nt, col_ramp.outputs["Color"], None, 0.7, "MULTIPLY", -450, 250)
    fib_dark = c.ramp(nt, [(0.38, c.gray(0.3)), (0.62, c.gray(1.0))], -700, 0)
    c.link(nt, fib.outputs["Fac"], fib_dark.inputs["Fac"])
    c.link(nt, fib_dark.outputs["Color"], c.inp(fib_col, "B_Color"))
    tone_col = c.mix_color(nt, c.out(fib_col, "Result_Color"), None, 0.4, "OVERLAY", -250, 250)
    tone_r = c.ramp(nt, [(0.3, c.gray(0.35)), (0.7, c.gray(0.65))], -700, -300)
    c.link(nt, tone.outputs["Fac"], tone_r.inputs["Fac"])
    c.link(nt, tone_r.outputs["Color"], c.inp(tone_col, "B_Color"))
    color_out = c.out(tone_col, "Result_Color")
    height = fib.outputs["Fac"]

    if knots:
        kv = c.coords(nt, seed + 3, scale=(0.5, 1.0, 1.0))
        vor = c.add(nt, "ShaderNodeTexVoronoi", -1000, -600, feature="F1")
        c.set_in(vor, Scale=1.1, Randomness=1.0)
        c.link(nt, kv, vor.inputs["Vector"])
        kmask = c.ramp(nt, [(0.0, c.gray(1.0)), (0.07, c.gray(0.9)), (0.16, c.gray(0.0))], -700, -600)
        c.link(nt, vor.outputs["Distance"], kmask.inputs["Fac"])
        kdark = c.mix_color(nt, color_out, c.hexc(dark), kmask.outputs["Color"], "MULTIPLY", -50, 250)
        color_out = c.out(kdark, "Result_Color")
        height = c.math_node(nt, "ADD", height, kmask.outputs["Color"], -450, -200).outputs[0]

    # Wear: edges go paler and rougher.
    fin = {"raw": (rough0, 0.0, 0.0), "oiled": (rough0 * 0.7, 0.0, 0.0), "varnished": (rough0 * 0.55, 1.0, 0.05)}[finish]
    rough = c.ramp(nt, [(0.0, c.gray(fin[0] * 0.8)), (1.0, c.gray(fin[0] * 1.2))], -250, 0)
    c.link(nt, fib.outputs["Fac"], rough.inputs["Fac"])
    rough_out = rough.outputs["Color"]
    if wear > 0:
        em = c.edge_mask(nt, 0.015)
        pale = c.mix_color(nt, color_out, c.hexc(light), c.math_node(nt, "MULTIPLY", em, wear, 0, 0).outputs[0], "MIX", 150, 250)
        color_out = c.out(pale, "Result_Color")
    c.link(nt, color_out, bsdf.inputs["Base Color"])
    c.link(nt, rough_out, bsdf.inputs["Roughness"])
    c.set_in(bsdf, Coat_Weight=fin[1], Coat_Roughness=fin[2], Specular_IOR_Level=0.4)
    b = c.bump(nt, height, 0.35 if finish == "raw" else 0.18, 0.01)
    c.link(nt, b.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def build_plank(name: str = "plank", length: float = 2.0, width: float = 0.3, thick: float = 0.05) -> bpy.types.Object:
    """Beveled plank along local X (the grain direction the material expects)."""
    return c.beveled_box(name, (length, width, thick), 0.006, (0, 0, thick / 2))
