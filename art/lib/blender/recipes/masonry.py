"""Recipe: concrete, plaster, brick and a reusable ground-grime layer (Blender 5.3).

Key ideas: (1) real walls are never one tone, so layer a macro cloud, a mid
stain pass and fine pitting; (2) height maps drive bump AND roughness so wet
and dry areas catch light differently; (3) grime is a *world-space-Z* mask
(darker at the base, noise-broken edge) multiplied into any existing material
by add_ground_grime, the technique used for dirt/moss at the bottom of objects.
"""

from __future__ import annotations

import math

import bpy

from . import common as c


def make_concrete_material(seed: int = 1, kind: str = "concrete", tone: str = "8d8b86") -> bpy.types.Material:
    """Poured concrete (pitted, stained) or plaster (smooth, trowel-mottled)."""
    if kind not in ("concrete", "plaster"):
        raise ValueError("kind must be 'concrete' or 'plaster'")
    mat = c.new_material(f"{kind}_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    base = c.hexc(tone)
    v = c.coords(nt, seed, scale=(1, 1, 1))

    macro = c.add(nt, "ShaderNodeTexNoise", -1000, 400)
    c.set_in(macro, Scale=1.6, Detail=6.0, Roughness=0.6, Distortion=0.4)
    c.link(nt, v, macro.inputs["Vector"])
    mid = c.add(nt, "ShaderNodeTexNoise", -1000, 100)
    c.set_in(mid, Scale=9.0, Detail=8.0, Roughness=0.65)
    c.link(nt, v, mid.inputs["Vector"])
    # Rain streaks: stretched in Z, only on the wall's vertical direction
    sv = c.coords(nt, seed + 8, scale=(6.0, 6.0, 0.6))
    streak = c.add(nt, "ShaderNodeTexNoise", -1000, -200)
    c.set_in(streak, Scale=6.0, Detail=4.0, Roughness=0.6)
    c.link(nt, sv, streak.inputs["Vector"])
    sr = c.ramp(nt, [(0.45, c.gray(1.0)), (0.7, c.gray(0.72))], -700, -200)
    c.link(nt, c.out(streak, "Fac"), sr.inputs["Fac"])
    tone_r = c.ramp(nt, [(0.35, (base[0] * 0.7, base[1] * 0.7, base[2] * 0.7, 1)), (0.65, (base[0] * 1.15, base[1] * 1.15, base[2] * 1.15, 1))], -700, 400)
    c.link(nt, c.out(macro, "Fac"), tone_r.inputs["Fac"])
    col = c.mix_color(nt, c.out(tone_r, "Color"), c.out(sr, "Color"), 1.0, "MULTIPLY", -400, 300)
    mid_r = c.ramp(nt, [(0.4, c.gray(0.82)), (0.6, c.gray(1.05))], -700, 100)
    c.link(nt, c.out(mid, "Fac"), mid_r.inputs["Fac"])
    col2 = c.mix_color(nt, c.out(col, "Result_Color"), c.out(mid_r, "Color"), 1.0, "MULTIPLY", -200, 300)

    # Pitting (air bubbles) = small Voronoi cells, concrete only.
    height: c.Socket = c.out(mid, "Fac")
    if kind == "concrete":
        pit = c.add(nt, "ShaderNodeTexVoronoi", -1000, -500, feature="F1")
        c.set_in(pit, Scale=90.0, Randomness=1.0)
        c.link(nt, v, pit.inputs["Vector"])
        pr = c.ramp(nt, [(0.0, c.gray(0.0)), (0.12, c.gray(1.0))], -700, -500)
        c.link(nt, c.out(pit, "Distance"), pr.inputs["Fac"])
        # a sparse mask so only a few cells are bubbles
        rnd = c.add(nt, "ShaderNodeTexNoise", -1000, -700)
        c.set_in(rnd, Scale=25.0, Detail=1.0)
        c.link(nt, v, rnd.inputs["Vector"])
        sparse = c.ramp(nt, [(0.55, c.gray(0.0)), (0.6, c.gray(1.0))], -700, -700)
        c.link(nt, c.out(rnd, "Fac"), sparse.inputs["Fac"])
        pits = c.math_node(nt, "MULTIPLY", c.out(pr, "Color"), c.out(sparse, "Color"), -450, -500)
        col2 = c.mix_color(nt, c.out(col2, "Result_Color"), c.gray(0.25), c.math_node(nt, "MULTIPLY", pits.outputs[0], 0.7, -300, -500).outputs[0], "MIX", 0, 300)
        height = c.math_node(nt, "SUBTRACT", c.out(mid, "Fac"), pits.outputs[0], -200, -500).outputs[0]
    c.link(nt, c.out(col2, "Result_Color"), bsdf.inputs["Base Color"])
    rr = c.ramp(nt, [(0.0, c.gray(0.95)), (1.0, c.gray(0.7))], 0, 100)
    c.link(nt, c.out(mid, "Fac"), rr.inputs["Fac"])
    c.link(nt, c.out(rr, "Color"), bsdf.inputs["Roughness"])
    bm = c.bump(nt, height, 0.4 if kind == "concrete" else 0.12, 0.01)
    c.link(nt, bm.outputs["Normal"], bsdf.inputs["Normal"])
    c.set_in(bsdf, Specular_IOR_Level=0.3)
    return mat


def make_brick_material(seed: int = 1, brick: str = "9a4a34", mortar: str = "b9b3a6", scale: float = 3.0) -> bpy.types.Material:
    """Running-bond brick wall facing -Y (rows along X, courses along Z).

    scale = bricks per unit width; per-brick tint comes from Color1/Color2 and a
    brick-level noise, mortar is recessed in the bump.
    """
    mat = c.new_material(f"brick_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    tc = c.add(nt, "ShaderNodeTexCoord", -1400, 0)
    mp = c.add(nt, "ShaderNodeMapping", -1200, 0)
    mp.inputs["Rotation"].default_value = (math.pi / 2, 0, 0)  # lay the Y plane onto XZ
    mp.inputs["Location"].default_value = c.seed_offset(seed) * 0.01
    c.link(nt, tc.outputs["Object"], mp.inputs["Vector"])
    br = c.add(nt, "ShaderNodeTexBrick", -900, 200)
    c.set_in(br, Scale=scale, Mortar_Size=0.015, Mortar_Smooth=0.1, Bias=0.0, Brick_Width=0.5, Row_Height=0.17)
    b = c.hexc(brick)
    br.inputs["Color1"].default_value = b
    br.inputs["Color2"].default_value = (b[0] * 0.6, b[1] * 0.55, b[2] * 0.55, 1)
    br.inputs["Mortar"].default_value = c.hexc(mortar)
    br.offset = 0.5
    br.squash = 1.0
    c.link(nt, mp.outputs["Vector"], br.inputs["Vector"])
    nv = c.coords(nt, seed + 6, scale=(1, 1, 1))
    nz = c.add(nt, "ShaderNodeTexNoise", -900, -150)
    c.set_in(nz, Scale=18.0, Detail=8.0, Roughness=0.6)
    c.link(nt, nv, nz.inputs["Vector"])
    nr = c.ramp(nt, [(0.3, c.gray(0.65)), (0.7, c.gray(1.1))], -650, -150)
    c.link(nt, c.out(nz, "Fac"), nr.inputs["Fac"])
    col = c.mix_color(nt, c.out(br, "Color"), c.out(nr, "Color"), 1.0, "MULTIPLY", -350, 150)
    c.link(nt, c.out(col, "Result_Color"), bsdf.inputs["Base Color"])
    # Mortar Fac: 1 on bricks, 0 in joints. Brick face roughness; bump uses face + grain.
    height = c.math_node(nt, "ADD", c.math_node(nt, "MULTIPLY", c.out(br, "Fac"), 0.8, -400, -300).outputs[0], c.math_node(nt, "MULTIPLY", c.out(nz, "Fac"), 0.2, -400, -450).outputs[0], -200, -300)
    bm = c.bump(nt, height.outputs[0], 0.7, 0.02)
    c.link(nt, bm.outputs["Normal"], bsdf.inputs["Normal"])
    c.set_in(bsdf, Roughness=0.88, Specular_IOR_Level=0.25)
    return mat


def add_ground_grime(mat: bpy.types.Material, height: float = 0.5, seed: int = 3, dirt: str = "2a2218", z_zero: float = 0.0) -> None:  # z_zero = object-local Z of the bottom edge
    """Darken `mat` toward the bottom: world-space Z mask, noise-broken, with rougher dirt.

    Rewires whatever feeds Base Color / Roughness through a Mix. Call after the
    base material is built. Raises ValueError if Base Color is not linked.
    """
    nt = mat.node_tree
    bsdf = c.principled(mat)
    if not bsdf.inputs["Base Color"].links:
        raise ValueError("add_ground_grime needs a linked Base Color")
    tc = c.add(nt, "ShaderNodeTexCoord", -1600, -1800)
    sep = c.add(nt, "ShaderNodeSeparateXYZ", -1400, -1800)
    c.link(nt, tc.outputs["Object"], sep.inputs["Vector"])
    zz = c.math_node(nt, "SUBTRACT", c.out(sep, "Z"), z_zero, -1200, -1800)
    inv = c.math_node(nt, "MULTIPLY", zz.outputs[0], -1.0, -1050, -1800)
    v = c.coords(nt, seed, scale=(1, 1, 1))
    nz = c.add(nt, "ShaderNodeTexNoise", -1400, -2050, noise_dimensions="3D")
    c.set_in(nz, Scale=7.0, Detail=12.0, Roughness=0.6)
    c.link(nt, v, nz.inputs["Vector"])
    # mask = noise*0.5 - z/height  (more dirt lower), then contrast with a ramp
    nh = c.math_node(nt, "MULTIPLY_ADD", inv.outputs[0], 1.0 / max(height, 1e-3), -900, -1900)
    nh.inputs[2].default_value = 0.9
    m2 = c.math_node(nt, "MULTIPLY_ADD", c.out(nz, "Fac"), 0.9, -750, -1900)
    c.link(nt, nh.outputs[0], m2.inputs[2])
    mask = c.ramp(nt, [(0.45, c.gray(0.0)), (0.8, c.gray(1.0))], -600, -1900)
    c.link(nt, m2.outputs[0], mask.inputs["Fac"])
    old_c = bsdf.inputs["Base Color"].links[0].from_socket
    mixc = c.mix_color(nt, old_c, c.hexc(dirt), c.out(mask, "Color"), "MIX", -300, -1700)
    c.link(nt, c.out(mixc, "Result_Color"), bsdf.inputs["Base Color"])
    rough_in = bsdf.inputs["Roughness"]
    old_r = rough_in.links[0].from_socket if rough_in.links else None
    mixr = c.add(nt, "ShaderNodeMix", -300, -1950, data_type="FLOAT")
    if old_r is not None:
        c.link(nt, old_r, c.inp(mixr, "A_Float"))
    else:
        c.inp(mixr, "A_Float").default_value = rough_in.default_value
    c.inp(mixr, "B_Float").default_value = 0.95
    c.link(nt, c.out(mask, "Color"), c.inp(mixr, "Factor_Float"))
    c.link(nt, c.out(mixr, "Result_Float"), rough_in)


def build_wall(name: str = "wall", w: float = 3.0, h: float = 2.0, d: float = 0.3) -> bpy.types.Object:
    """Wall slab standing on z=0, front face toward -Y, with a small bevel."""
    return c.beveled_box(name, (w, d, h), 0.01, (0, 0, h / 2))
