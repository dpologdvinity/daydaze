"""Recipe: molded plastic and perforated mesh fabric (Blender 5.3).

Plastic = Principled with a mid roughness, a faint clear coat and a very fine
orange-peel bump (two noise octaves, strength 0.05) that breaks up the
mirror-perfect reflection of a CG surface. Mesh fabric = a grid of round holes
made from two sine waves: `alpha` mode cuts the holes (alpha clip, exports as
alphaMode MASK) and `bump` mode keeps a solid sheet with the holes as a normal
detail (bakes into a normal map, no transparency).
Frequencies assume a ~1 m object; pass `scale_m` for small parts.
"""

from __future__ import annotations

import math

import bpy

from . import common as c


def make_plastic_material(color: str = "1c1c1e", roughness: float = 0.4, textured: bool = True,
                          seed: int = 1, scale_m: float = 1.0) -> bpy.types.Material:
    """Molded plastic; `color` is an sRGB hex. `textured` adds the orange-peel bump."""
    if not 0.0 <= roughness <= 1.0:
        raise ValueError("roughness must be within 0..1")
    mat = c.new_material(f"plastic_{color}_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    bsdf.inputs["Base Color"].default_value = c.hexc(color)
    c.set_in(bsdf, Roughness=roughness, Coat_Weight=0.15, Coat_Roughness=0.3, Specular_IOR_Level=0.5)
    if textured:
        v = c.coords(nt, seed, scale_m=scale_m)
        coarse = c.add(nt, "ShaderNodeTexNoise", -900, -300)
        c.set_in(coarse, Scale=180.0, Detail=2.0, Roughness=0.5)
        c.link(nt, v, coarse.inputs["Vector"])
        fine = c.add(nt, "ShaderNodeTexNoise", -900, -550)
        c.set_in(fine, Scale=700.0, Detail=1.0, Roughness=0.5)
        c.link(nt, v, fine.inputs["Vector"])
        h = c.mix_color(nt, c.out(coarse, "Fac"), c.out(fine, "Fac"), 0.4, "MIX", -600, -400)
        b = c.bump(nt, c.out(h, "Result_Color"), 0.05, 0.002 * scale_m, x=-300, y=-400)
        c.link(nt, b.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _hole_threshold(ratio: float, n: int = 96) -> float:
    """Threshold t so that |sin(a) * sin(b)| > t on `ratio` of the area (sampled grid, bisection)."""
    vals = sorted(abs(math.sin(math.pi * (i + 0.5) / n) * math.sin(math.pi * (j + 0.5) / n)) for i in range(n) for j in range(n))
    return vals[min(len(vals) - 1, int((1.0 - ratio) * len(vals)))]


def make_mesh_fabric(color: str = "15161a", hole_pitch_m: float = 0.004, hole_ratio: float = 0.55,
                     mode: str = "alpha", axes: tuple[str, str] = ("X", "Z"), seed: int = 1) -> bpy.types.Material:
    """Perforated sheet: round holes every `hole_pitch_m` (meters, Object space), `hole_ratio` 0..1 of open area.

    mode "alpha": holes are transparent (alpha clip). mode "bump": solid sheet with a hole normal pattern.
    `axes` are the two Object axes spanning the sheet (a chair back faces Y, so X and Z).
    """
    if mode not in ("alpha", "bump"):
        raise ValueError("mode must be alpha or bump")
    if not 0.05 <= hole_ratio <= 0.95 or hole_pitch_m <= 0:
        raise ValueError("hole_ratio must be within 0.05..0.95 and hole_pitch_m positive")
    mat = c.new_material(f"meshfabric_{color}_{mode}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    bsdf.inputs["Base Color"].default_value = c.hexc(color)
    c.set_in(bsdf, Roughness=0.8, Sheen_Weight=0.4)
    sep = c.add(nt, "ShaderNodeSeparateXYZ", -1100, 0)
    c.link(nt, c.coords(nt, seed), sep.inputs["Vector"])
    k = 2 * math.pi / hole_pitch_m
    waves = [c.math_node(nt, "SINE", c.math_node(nt, "MULTIPLY", c.out(sep, ax), k, x=-950, y=y).outputs[0], x=-800, y=y)
             for ax, y in zip(axes, (150, -150), strict=True)]
    prod = c.math_node(nt, "MULTIPLY", waves[0].outputs[0], waves[1].outputs[0], x=-600, y=0)
    mag = c.math_node(nt, "ABSOLUTE", prod.outputs[0], x=-500, y=0)  # 1 at hole centers, 0 on the grid lines
    thr = _hole_threshold(hole_ratio)
    solid = c.math_node(nt, "LESS_THAN", mag.outputs[0], thr, x=-400, y=0)
    if mode == "alpha":
        c.link(nt, solid.outputs[0], bsdf.inputs["Alpha"])
    else:
        sm = c.math_node(nt, "SMOOTH_MIN", mag.outputs[0], thr, x=-400, y=-250)
        sm.inputs[2].default_value = 0.1
        b = c.bump(nt, sm.outputs[0], 0.8, hole_pitch_m * 0.3, x=-150, y=-250)
        c.link(nt, b.outputs["Normal"], bsdf.inputs["Normal"])
    return mat
