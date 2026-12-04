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


def make_concrete_material(seed: int = 1, kind: str = "concrete", tone: str = "8a8576", formwork: bool = True, wall: bool = False) -> bpy.types.Material:
    """Poured concrete (speckled, formwork seams) or plaster (smooth, mottled).

    Compared against a CC0 photo, real concrete is *uniform*: a faint large-scale
    tone drift (about +-6 percent), thousands of tiny dark air-bubble specks, thin
    dark formwork seams every ~1 m, and almost no mid-scale blotching. `wall=True`
    lays the seam grid on the XZ plane (wall facing -Y); otherwise on XY."""
    if kind not in ("concrete", "plaster"):
        raise ValueError("kind must be 'concrete' or 'plaster'")
    mat = c.new_material(f"{kind}_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    base = c.hexc(tone)

    def scaled(k: float) -> tuple[float, float, float, float]:
        return (base[0] * k, base[1] * k, base[2] * k, 1.0)

    v = c.coords(nt, seed, scale=(1, 1, 1))
    macro = c.add(nt, "ShaderNodeTexNoise", -1000, 400)
    c.set_in(macro, Scale=1.4, Detail=5.0, Roughness=0.6)
    c.link(nt, v, macro.inputs["Vector"])
    mid = c.add(nt, "ShaderNodeTexNoise", -1000, 100)
    c.set_in(mid, Scale=40.0, Detail=8.0, Roughness=0.7)
    c.link(nt, v, mid.inputs["Vector"])
    tone_r = c.ramp(nt, [(0.3, scaled(0.92)), (0.7, scaled(1.07))], -700, 400)
    c.link(nt, c.out(macro, "Fac"), tone_r.inputs["Fac"])
    mid_r = c.ramp(nt, [(0.35, c.gray(0.93)), (0.65, c.gray(1.04))], -700, 100)
    c.link(nt, c.out(mid, "Fac"), mid_r.inputs["Fac"])
    col = c.mix_color(nt, c.out(tone_r, "Color"), c.out(mid_r, "Color"), 1.0, "MULTIPLY", -400, 300)
    color_sock = c.out(col, "Result_Color")
    height: c.Socket = c.out(mid, "Fac")

    if kind == "concrete":
        # Air bubbles: tiny Voronoi pits, sparse via a noise gate.
        pit = c.add(nt, "ShaderNodeTexVoronoi", -1000, -300, feature="F1")
        c.set_in(pit, Scale=420.0, Randomness=1.0)
        c.link(nt, v, pit.inputs["Vector"])
        pr = c.ramp(nt, [(0.0, c.gray(1.0)), (0.3, c.gray(0.0))], -700, -300)
        c.link(nt, c.out(pit, "Distance"), pr.inputs["Fac"])
        rnd = c.add(nt, "ShaderNodeTexNoise", -1000, -550)
        c.set_in(rnd, Scale=60.0, Detail=3.0)
        c.link(nt, v, rnd.inputs["Vector"])
        sparse = c.ramp(nt, [(0.38, c.gray(0.0)), (0.46, c.gray(1.0))], -700, -550)
        c.link(nt, c.out(rnd, "Fac"), sparse.inputs["Fac"])
        pits = c.math_node(nt, "MULTIPLY", c.out(pr, "Color"), c.out(sparse, "Color"), -450, -400)
        color_sock = c.out(c.mix_color(nt, color_sock, scaled(0.3), c.math_node(nt, "MULTIPLY", pits.outputs[0], 0.9, -300, -400).outputs[0], "MIX", -100, 300), "Result_Color")
        height = c.math_node(nt, "SUBTRACT", c.out(mid, "Fac"), pits.outputs[0], -200, -400).outputs[0]
        # Subtle rain streaking, vertical on walls.
        sv = c.coords(nt, seed + 8, scale=(8.0, 8.0, 0.7) if wall is False else (8.0, 0.7, 8.0))
        st = c.add(nt, "ShaderNodeTexNoise", -1000, -800)
        c.set_in(st, Scale=5.0, Detail=4.0)
        c.link(nt, sv, st.inputs["Vector"])
        sr = c.ramp(nt, [(0.4, c.gray(1.0)), (0.7, c.gray(0.9))], -700, -800)
        c.link(nt, c.out(st, "Fac"), sr.inputs["Fac"])
        color_sock = c.out(c.mix_color(nt, color_sock, c.out(sr, "Color"), 1.0, "MULTIPLY", 100, 300), "Result_Color")

    if formwork and kind == "concrete":
        # Panel seams: a coarse Brick grid with hairline mortar (1.2 x 0.6 m panels).
        mp = c.add(nt, "ShaderNodeMapping", -1000, -1100)
        tc = c.add(nt, "ShaderNodeTexCoord", -1200, -1100)
        if wall:
            mp.inputs["Rotation"].default_value = (math.pi / 2, 0, 0)
        c.link(nt, tc.outputs["Object"], mp.inputs["Vector"])
        br = c.add(nt, "ShaderNodeTexBrick", -800, -1100, offset=0.0)
        c.set_in(br, Scale=1.0, Mortar_Size=0.0015, Mortar_Smooth=0.6, Brick_Width=1.2, Row_Height=0.6)
        br.inputs["Color1"].default_value = c.gray(1.0)
        br.inputs["Color2"].default_value = c.gray(1.0)
        br.inputs["Mortar"].default_value = c.gray(0.0)
        c.link(nt, mp.outputs["Vector"], br.inputs["Vector"])
        bw = c.add(nt, "ShaderNodeRGBToBW", -650, -1100)
        c.link(nt, c.out(br, "Color"), bw.inputs["Color"])
        seam = c.math_node(nt, "MULTIPLY_ADD", bw.outputs[0], 0.28, -550, -1100)
        seam.inputs[2].default_value = 0.72
        color_sock = c.out(c.mix_color(nt, color_sock, None, 1.0, "MULTIPLY", 300, 300), "Result_Color")
        mixn = color_sock.node
        gg = c.add(nt, "ShaderNodeCombineColor", -400, -1100)
        for ch in ("Red", "Green", "Blue"):
            c.link(nt, seam.outputs[0], gg.inputs[ch])
        c.link(nt, gg.outputs[0], c.inp(mixn, "B_Color"))
        height = c.math_node(nt, "MULTIPLY", height, seam.outputs[0], -200, -700).outputs[0]

    c.link(nt, color_sock, bsdf.inputs["Base Color"])
    rr = c.ramp(nt, [(0.0, c.gray(0.93)), (1.0, c.gray(0.75))], 0, 100)
    c.link(nt, c.out(mid, "Fac"), rr.inputs["Fac"])
    c.link(nt, c.out(rr, "Color"), bsdf.inputs["Roughness"])
    bm = c.bump(nt, height, 0.5 if kind == "concrete" else 0.12, 0.002)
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


def add_ground_grime(mat: bpy.types.Material, height: float = 0.5, seed: int = 3, dirt: str = "3a3025", z_zero: float = 0.0) -> None:  # z_zero = object-local Z of the bottom edge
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
    """Wall slab with origin at its center (local Z from -h/2), front face toward -Y, small bevel.
    Place it with obj.location = (x, y, h/2) and use add_ground_grime(z_zero=-h/2)."""
    return c.beveled_box(name, (w, d, h), 0.01, (0, 0, h / 2))
