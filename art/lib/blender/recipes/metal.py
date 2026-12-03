"""Recipe: brushed, scratched, galvanized and rusted metal (Blender 5.3).

Key idea: metal reads as real from its roughness map, not its color. Anisotropic
streak noise (stretched coordinates) drives roughness and a faint bump; thin
thresholded noise bands, in two rotated layers, are scratches that go lighter
and rougher; rust is a thresholded noise mask biased toward edges that flips
the surface from metallic=1 to a dielectric orange-brown with rough=0.9.
"""

from __future__ import annotations

import bpy

from . import common as c

KINDS = ("brushed", "scratched", "galvanized", "rusted")
# metal base colors (linear-ish F0 values commonly used for PBR)
BASE = {"steel": "c7c9cc", "aluminum": "d4d6d8", "iron": "8f9094", "brass": "d9b36a"}


def make_metal_material(seed: int = 1, kind: str = "scratched", base: str = "steel", rust_amount: float = 0.5, scale_m: float = 1.0) -> bpy.types.Material:
    """Build a metal material of the given kind. Raises ValueError on bad input."""
    if kind not in KINDS:
        raise ValueError(f"unknown kind {kind!r}; choose from {KINDS}")
    if base not in BASE:
        raise ValueError(f"unknown base {base!r}; choose from {sorted(BASE)}")
    mat = c.new_material(f"metal_{kind}_{base}_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    base_col = c.hexc(BASE[base])

    # Streaks: coordinates stretched 1:200 along X (long thin features).
    sv = c.coords(nt, seed, scale=(1.0, 220.0, 1.0), scale_m=scale_m)
    streak = c.add(nt, "ShaderNodeTexNoise", -1000, 300)
    c.set_in(streak, Scale=3.0, Detail=4.0, Roughness=0.6)
    c.link(nt, sv, streak.inputs["Vector"])

    # Cloudy large-scale variation so reflections never look CG-perfect.
    cv = c.coords(nt, seed + 5, scale=(1, 1, 1), scale_m=scale_m)
    cloud = c.add(nt, "ShaderNodeTexNoise", -1000, 0)
    c.set_in(cloud, Scale=3.0, Detail=6.0, Roughness=0.55)
    c.link(nt, cv, cloud.inputs["Vector"])

    rough_lo, rough_hi = (0.22, 0.38) if kind != "galvanized" else (0.35, 0.5)
    if kind == "brushed":
        rough_lo, rough_hi = 0.28, 0.42
    rough = c.ramp(nt, [(0.3, c.gray(rough_lo)), (0.7, c.gray(rough_hi))], -700, 300)
    c.link(nt, streak.outputs["Fac"], rough.inputs["Fac"])
    rough_out = rough.outputs["Color"]
    cloud_r = c.ramp(nt, [(0.35, c.gray(0.0)), (0.65, c.gray(0.45))], -700, 0)
    c.link(nt, cloud.outputs["Fac"], cloud_r.inputs["Fac"])
    color = c.mix_color(nt, base_col, c.gray(0.55), cloud_r.outputs[0], "MULTIPLY", -400, 300)
    color_out = c.out(color, "Result_Color")
    height = streak.outputs["Fac"]
    bump_strength = 0.08

    if kind in ("scratched", "rusted"):
        # Two scratch layers at different angles: a narrow band of a stretched noise.
        layers = []
        for i, (ang, sc) in enumerate(((0.35, 260.0), (-1.1, 340.0))):
            mp = c.add(nt, "ShaderNodeMapping", -1200, -400 - 250 * i)
            tc = c.add(nt, "ShaderNodeTexCoord", -1400, -400 - 250 * i)
            mp.inputs["Location"].default_value = c.seed_offset(seed + 20 + i)
            mp.inputs["Rotation"].default_value = (0, 0, ang)
            mp.inputs["Scale"].default_value = (1.0 / scale_m, sc / scale_m, 1.0 / scale_m)
            c.link(nt, tc.outputs["Object"], mp.inputs["Vector"])
            n = c.add(nt, "ShaderNodeTexNoise", -1000, -400 - 250 * i)
            c.set_in(n, Scale=2.5, Detail=1.0, Roughness=0.5)
            c.link(nt, mp.outputs["Vector"], n.inputs["Vector"])
            band = c.ramp(nt, [(0.0, c.gray(0.0)), (0.585, c.gray(0.0)), (0.6, c.gray(1.0)), (0.615, c.gray(0.0)), (1.0, c.gray(0.0))], -700, -400 - 250 * i, "LINEAR")
            c.link(nt, n.outputs["Fac"], band.inputs["Fac"])
            layers.append(band.outputs["Color"])
        both = c.math_node(nt, "ADD", layers[0], layers[1], -450, -450, clamp=True)
        color_out = c.out(c.mix_color(nt, color_out, c.gray(0.9), c.math_node(nt, "MULTIPLY", both.outputs[0], 0.7, -300, -450).outputs[0], "MIX", -150, 250), "Result_Color")
        rough_out = c.out(c.mix_color(nt, rough_out, c.gray(0.65), both.outputs[0], "MIX", -150, 100), "Result_Color")
        height = c.math_node(nt, "ADD", height, c.math_node(nt, "MULTIPLY", both.outputs[0], 2.0, -300, -600).outputs[0], -150, -600).outputs[0]
        bump_strength = 0.2

    metallic: c.Socket | float = 1.0
    if kind == "galvanized":
        # Spangle: big Voronoi cells with random brightness (zinc crystals).
        vv = c.coords(nt, seed + 9, scale=(1, 1, 1), scale_m=scale_m)
        vor = c.add(nt, "ShaderNodeTexVoronoi", -1000, -900, feature="F1")
        c.set_in(vor, Scale=14.0, Randomness=1.0)
        c.link(nt, vv, vor.inputs["Vector"])
        sep = c.add(nt, "ShaderNodeSeparateColor", -800, -900)
        c.link(nt, vor.outputs["Color"], sep.inputs["Color"])
        sp = c.ramp(nt, [(0.0, c.gray(0.55)), (1.0, c.gray(1.0))], -600, -900)
        c.link(nt, sep.outputs["Red"], sp.inputs["Fac"])
        color_out = c.out(c.mix_color(nt, color_out, sp.outputs["Color"], 0.8, "MULTIPLY", -150, 250), "Result_Color")
        height = vor.outputs["Distance"]
        bump_strength = 0.05

    if kind == "rusted":
        rv = c.coords(nt, seed + 31, scale=(1, 1, 1), scale_m=scale_m)
        rn = c.add(nt, "ShaderNodeTexNoise", -1000, -1200)
        c.set_in(rn, Scale=4.0, Detail=10.0, Roughness=0.65, Distortion=0.3)
        c.link(nt, rv, rn.inputs["Vector"])
        em = c.edge_mask(nt, 0.02, -800, -1500)
        edge_bias = c.math_node(nt, "MULTIPLY", em, 0.25, -300, -1300)
        total = c.math_node(nt, "ADD", rn.outputs["Fac"], edge_bias.outputs[0], -150, -1300)
        thresh = 0.62 - 0.3 * rust_amount
        mask = c.ramp(nt, [(thresh, c.gray(0.0)), (thresh + 0.07, c.gray(1.0))], 0, -1300, "EASE")
        c.link(nt, total.outputs[0], mask.inputs["Fac"])
        # Rust color: dark brown -> orange, driven by fine noise.
        fine = c.add(nt, "ShaderNodeTexNoise", -1000, -1500)
        c.set_in(fine, Scale=40.0, Detail=8.0, Roughness=0.7)
        c.link(nt, rv, fine.inputs["Vector"])
        rust_col = c.ramp(nt, [(0.3, c.hexc("3a1c0d")), (0.55, c.hexc("8a3c14")), (0.8, c.hexc("b5602a"))], 250, -1300)
        c.link(nt, fine.outputs["Fac"], rust_col.inputs["Fac"])
        color_out = c.out(c.mix_color(nt, color_out, rust_col.outputs["Color"], mask.outputs["Color"], "MIX", 400, 250), "Result_Color")
        rough_out = c.out(c.mix_color(nt, rough_out, c.gray(0.92), mask.outputs["Color"], "MIX", 400, 100), "Result_Color")
        metallic = c.math_node(nt, "SUBTRACT", 1.0, mask.outputs["Color"], 400, -100, clamp=True).outputs[0]
        height = c.math_node(nt, "ADD", height, c.math_node(nt, "MULTIPLY", fine.outputs["Fac"], mask.outputs["Color"], 250, -1500).outputs[0], 550, -600).outputs[0]
        bump_strength = 0.5

    c.link(nt, color_out, bsdf.inputs["Base Color"])
    c.link(nt, rough_out, bsdf.inputs["Roughness"])
    if isinstance(metallic, float):
        bsdf.inputs["Metallic"].default_value = metallic
    else:
        c.link(nt, metallic, bsdf.inputs["Metallic"])
    b = c.bump(nt, height, bump_strength, 0.01 * scale_m)
    c.link(nt, b.outputs["Normal"], bsdf.inputs["Normal"])
    return mat
