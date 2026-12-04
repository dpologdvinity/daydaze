"""Recipe: skin with subsurface scattering (Blender 5.3 Principled BSDF).

Key insights: (1) 5.x Cycles has multi-bounce random-walk SSS, so thick or
overlapping parts no longer go black and one `Subsurface Weight` of ~1 is the
base; the old `Subsurface Color` input is gone (the Base Color tints it).
(2) Radius is per channel, red scatters farthest: (1.0, 0.2, 0.1) x scale.
(3) Skin is not one color: yellow on the top, red/pink through the middle, bluish at
the bottom (face "color zones"), then pores (Voronoi bump) and an oily T-zone.
Zones here use Object Z of a head-like object: top is +Z.
"""

from __future__ import annotations

import bpy

from . import common as c

TONES = {"pale": "e8c4b0", "light": "d9a98a", "tan": "b98462", "brown": "8a5a3c", "deep": "5a3825"}


def make_skin_material(seed: int = 1, tone: str = "light", sss_scale: float = 0.01, pores: float = 0.25, height: float = 1.0) -> bpy.types.Material:
    """Skin for an object of ~`height` meters tall, centered at the origin (zones use Object Z)."""
    if tone not in TONES:
        raise ValueError(f"tone must be one of {sorted(TONES)}")
    mat = c.new_material(f"skin_{tone}_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    base = c.hexc(TONES[tone])
    sep = c.add(nt, "ShaderNodeSeparateXYZ", -1100, 600)
    tc = c.add(nt, "ShaderNodeTexCoord", -1300, 600)
    c.link(nt, tc.outputs["Object"], sep.inputs["Vector"])
    zn = c.math_node(nt, "MULTIPLY_ADD", c.out(sep, "Z"), 0.5 / max(height, 1e-3), -900, 600, clamp=True)
    zn.inputs[2].default_value = 0.5  # 0 at the bottom, 1 at the top
    # zones: bluish bottom, pink middle, yellowish top (as multipliers of the base tone)
    zr = c.ramp(nt, [(0.0, (0.92, 0.95, 1.05, 1.0)), (0.5, (1.0, 0.9, 0.9, 1.0)), (1.0, (1.05, 1.02, 0.85, 1.0))], -700, 600)
    c.link(nt, zn.outputs[0], zr.inputs["Fac"])
    v = c.coords(nt, seed, scale=(1, 1, 1))
    mott = c.add(nt, "ShaderNodeTexNoise", -900, 300)
    c.set_in(mott, Scale=6.0, Detail=5.0, Roughness=0.6)
    c.link(nt, v, mott.inputs["Vector"])
    mr = c.ramp(nt, [(0.35, c.gray(0.93)), (0.65, c.gray(1.05))], -700, 300)
    c.link(nt, c.out(mott, "Fac"), mr.inputs["Fac"])
    col = c.mix_color(nt, base, c.out(zr, "Color"), 1.0, "MULTIPLY", -450, 450)
    col2 = c.mix_color(nt, c.out(col, "Result_Color"), c.out(mr, "Color"), 1.0, "MULTIPLY", -250, 450)
    c.link(nt, c.out(col2, "Result_Color"), bsdf.inputs["Base Color"])
    # pores
    por = c.add(nt, "ShaderNodeTexVoronoi", -900, -100, feature="F1")
    c.set_in(por, Scale=900.0 / max(height, 0.1) * 0.2, Randomness=1.0)
    c.link(nt, v, por.inputs["Vector"])
    pr = c.ramp(nt, [(0.0, c.gray(0.0)), (0.35, c.gray(1.0))], -700, -100)
    c.link(nt, c.out(por, "Distance"), pr.inputs["Fac"])
    bm = c.bump(nt, c.out(pr, "Color"), pores, 0.0008, x=-250, y=-100)
    c.link(nt, bm.outputs["Normal"], bsdf.inputs["Normal"])
    # oily T-zone: lower roughness where the mottle noise is high
    rr = c.ramp(nt, [(0.3, c.gray(0.55)), (0.7, c.gray(0.38))], -450, 100)
    c.link(nt, c.out(mott, "Fac"), rr.inputs["Fac"])
    c.link(nt, c.out(rr, "Color"), bsdf.inputs["Roughness"])
    c.set_in(bsdf, Subsurface_Weight=1.0, Subsurface_Scale=sss_scale, Subsurface_Radius=(1.0, 0.2, 0.1), Specular_IOR_Level=0.5, Sheen_Weight=0.1, Sheen_Roughness=0.3)
    return mat
