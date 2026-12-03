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

# species -> (light hex, dark hex, Wave scale: ring period = 2*pi/(20*scale) m, base roughness, latewood contrast)
SPECIES: dict[str, tuple[str, str, float, float, float]] = {
    "oak": ("a8743a", "5a3416", 46.0, 0.55, 0.45),
    "walnut": ("6a3416", "1c0c04", 28.0, 0.5, 0.75),
    "pine": ("d09a50", "9a5a24", 26.0, 0.6, 0.55),
    "cherry": ("b4623e", "6e301a", 52.0, 0.5, 0.5),
    "ebony": ("3a2c24", "130d0a", 60.0, 0.45, 0.5),
}
FINISHES = ("raw", "oiled", "varnished")


def make_wood_material(seed: int = 1, species: str = "oak", finish: str = "oiled", knots: bool = True, wear: float = 0.5) -> bpy.types.Material:
    """Build a wood material. Raises ValueError on an unknown species/finish.

    Real boards are cut so growth rings cross the face obliquely: the ring axis
    drifts in Z along the length (z = a + s*x), which draws the long "cathedral"
    arches of flat-sawn timber. Ring contrast is low (latewood is only ~25 percent
    darker); the realism comes from stretch (~1:15) and fine pores, not from bold lines."""
    if species not in SPECIES:
        raise ValueError(f"unknown species {species!r}; choose from {sorted(SPECIES)}")
    if finish not in FINISHES:
        raise ValueError(f"unknown finish {finish!r}; choose from {FINISHES}")
    light, dark, ring_scale, rough0, contrast = SPECIES[species]
    rnd = c.random.Random(seed)
    mat = c.new_material(f"wood_{species}_{finish}_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)

    # Ring axis geometry: (x, y + y0 + warp, a + s*x + warp) fed to RINGS around X.
    tc = c.add(nt, "ShaderNodeTexCoord", -1600, 400)
    sep = c.add(nt, "ShaderNodeSeparateXYZ", -1400, 400)
    c.link(nt, tc.outputs["Object"], sep.inputs["Vector"])
    slope = rnd.uniform(0.12, 0.3)
    tilt = c.math_node(nt, "MULTIPLY_ADD", c.out(sep, "X"), slope, -1250, 300)
    tilt.inputs[2].default_value = rnd.uniform(0.05, 0.12)  # axis depth below the face (m)
    ypos = c.math_node(nt, "ADD", c.out(sep, "Y"), rnd.uniform(-0.05, 0.05), -1250, 450)
    comb = c.add(nt, "ShaderNodeCombineXYZ", -1100, 400)
    c.link(nt, c.out(sep, "X"), comb.inputs["X"])
    c.link(nt, ypos.outputs[0], comb.inputs["Y"])
    c.link(nt, tilt.outputs[0], comb.inputs["Z"])
    # Low-frequency warp stretched along the grain (ring wobble without zebra stripes).
    wv = c.coords(nt, seed, scale=(2.0, 25.0, 25.0))
    warp = c.add(nt, "ShaderNodeTexNoise", -1100, 650)
    c.set_in(warp, Scale=1.0, Detail=3.0, Roughness=0.55)
    c.link(nt, wv, warp.inputs["Vector"])
    sub = c.add(nt, "ShaderNodeVectorMath", -950, 650, operation="SUBTRACT")
    c.link(nt, c.out(warp, "Color"), sub.inputs[0])
    sub.inputs[1].default_value = (0.5, 0.5, 0.5)
    wadd = c.add(nt, "ShaderNodeVectorMath", -800, 500, operation="MULTIPLY_ADD")
    c.link(nt, sub.outputs[0], wadd.inputs[0])
    wadd.inputs[1].default_value = (0.0, 0.03, 0.03)
    c.link(nt, comb.outputs[0], wadd.inputs[2])
    wave = c.add(nt, "ShaderNodeTexWave", -650, 400, wave_type="RINGS", rings_direction="X", wave_profile="SAW")
    c.set_in(wave, Scale=ring_scale, Distortion=1.5, Detail=3.0, Detail_Scale=3.0, Detail_Roughness=0.5)
    c.link(nt, wadd.outputs[0], wave.inputs["Vector"])

    # Fibers: extremely stretched noise along the grain.
    fib_v = c.coords(nt, seed + 7, scale=(0.03, 1.0, 1.0))
    fib = c.add(nt, "ShaderNodeTexNoise", -1000, 0, noise_dimensions="3D")
    c.set_in(fib, Scale=450.0, Detail=4.0, Roughness=0.7)
    c.link(nt, fib_v, fib.inputs["Vector"])

    # Low-frequency tone variation between boards/regions.
    tone_v = c.coords(nt, seed + 13, scale=(0.15, 1, 1))
    tone = c.add(nt, "ShaderNodeTexNoise", -1000, -300)
    c.set_in(tone, Scale=6.0, Detail=3.0)
    c.link(nt, tone_v, tone.inputs["Vector"])

    lw = c.hexc(light)
    dk = tuple(lw[i] + (c.hexc(dark)[i] - lw[i]) * contrast for i in range(3)) + (1.0,)
    col_ramp = c.ramp(nt, [(0.0, lw), (0.62, lw), (0.9, dk), (1.0, dk)], -700, 300)
    c.link(nt, wave.outputs["Fac"], col_ramp.inputs["Fac"])
    # Fibers darken pores a little; tone shifts brightness.
    fib_col = c.mix_color(nt, col_ramp.outputs["Color"], None, 0.45, "MULTIPLY", -450, 250)
    fib_dark = c.ramp(nt, [(0.4, c.gray(0.5)), (0.6, c.gray(1.0))], -700, 0)
    c.link(nt, fib.outputs["Fac"], fib_dark.inputs["Fac"])
    c.link(nt, fib_dark.outputs["Color"], c.inp(fib_col, "B_Color"))
    tone_col = c.mix_color(nt, c.out(fib_col, "Result_Color"), None, 0.4, "OVERLAY", -250, 250)
    tone_r = c.ramp(nt, [(0.3, c.gray(0.35)), (0.7, c.gray(0.65))], -700, -300)
    c.link(nt, tone.outputs["Fac"], tone_r.inputs["Fac"])
    c.link(nt, tone_r.outputs["Color"], c.inp(tone_col, "B_Color"))
    color_out = c.out(tone_col, "Result_Color")
    height = fib.outputs["Fac"]

    if knots:
        kv = c.coords(nt, seed + 3, scale=(0.6, 1.0, 1.0))
        vor = c.add(nt, "ShaderNodeTexVoronoi", -1000, -600, feature="F1")
        c.set_in(vor, Scale=3.0, Randomness=1.0)
        c.link(nt, kv, vor.inputs["Vector"])
        kmask = c.ramp(nt, [(0.0, c.gray(1.0)), (0.03, c.gray(0.8)), (0.045, c.gray(0.0))], -700, -600)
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
    b = c.bump(nt, height, 0.5 if finish == "raw" else 0.3, 0.0008)
    c.link(nt, b.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def build_plank(name: str = "plank", length: float = 2.0, width: float = 0.3, thick: float = 0.05) -> bpy.types.Object:
    """Beveled plank along local X (the grain direction the material expects)."""
    return c.beveled_box(name, (length, width, thick), 0.006, (0, 0, thick / 2))
