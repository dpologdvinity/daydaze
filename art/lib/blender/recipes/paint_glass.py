"""Recipe: metallic car paint under clearcoat, and clear/dirty glass (Blender 5.3).

Key idea: flakes live UNDER the clear coat. Tiny Voronoi cells become a
normal-map bump on the base layer only (Principled `Normal`), while the coat
gets its own gentle orange-peel bump (`Coat Normal`), so highlights are sharp
and glittery yet the lacquer still reads as a smooth wet layer. A Layer Weight
facing ramp shifts the base hue at grazing angles for pearl paint. Glass is
Principled transmission 1, IOR 1.45, near-zero roughness; dirt is a roughness
and tint mask, never an opacity hack.
"""

from __future__ import annotations

import bpy

from . import common as c


def make_car_paint_material(seed: int = 1, color: str = "7a0c14", flake: float = 0.35, flake_scale: float = 500.0, pearl: str | None = None) -> bpy.types.Material:
    """Metallic lacquer. `pearl` is an optional sRGB hex seen at grazing angles."""
    mat = c.new_material(f"carpaint_{color}_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    base = c.hexc(color)
    if pearl:
        lw = c.add(nt, "ShaderNodeLayerWeight", -800, 300)
        lw.inputs["Blend"].default_value = 0.35
        cr = c.ramp(nt, [(0.2, base), (0.85, c.hexc(pearl))], -550, 300)
        c.link(nt, c.out(lw, "Facing"), cr.inputs["Fac"])
        c.link(nt, c.out(cr, "Color"), bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = base
    c.set_in(bsdf, Metallic=0.85, Roughness=0.3, Coat_Weight=1.0, Coat_Roughness=0.03, Coat_IOR=1.5)

    # Flakes: random-colored Voronoi cells -> normal map on the base layer only.
    fv = c.coords(nt, seed, scale=(1, 1, 1))
    vor = c.add(nt, "ShaderNodeTexVoronoi", -800, -100, feature="F1")
    c.set_in(vor, Scale=flake_scale, Randomness=1.0)
    c.link(nt, fv, vor.inputs["Vector"])
    nm = c.add(nt, "ShaderNodeNormalMap", -450, -100, space="OBJECT")
    nm.inputs["Strength"].default_value = flake
    c.link(nt, c.out(vor, "Color"), nm.inputs["Color"])
    c.link(nt, nm.outputs["Normal"], bsdf.inputs["Normal"])

    # Orange peel on the lacquer: very fine, very weak bump on the coat normal.
    pv = c.coords(nt, seed + 2, scale=(1, 1, 1))
    pn = c.add(nt, "ShaderNodeTexNoise", -800, -450)
    c.set_in(pn, Scale=250.0, Detail=1.0)
    c.link(nt, pv, pn.inputs["Vector"])
    pb = c.bump(nt, c.out(pn, "Fac"), 0.04, 0.01, x=-450, y=-450)
    c.link(nt, pb.outputs["Normal"], bsdf.inputs["Coat Normal"])
    return mat


def make_glass_material(tint: str = "e8f4f0", dirt: float = 0.0, seed: int = 1, ior: float = 1.45) -> bpy.types.Material:
    """Clear glass; `dirt` 0..1 adds smudged roughness (and slight milk) over the surface."""
    mat = c.new_material(f"glass_{seed}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    c.set_in(bsdf, Base_Color=c.hexc(tint), Metallic=0.0, Roughness=0.0, IOR=ior, Transmission_Weight=1.0)
    if dirt > 0:
        v = c.coords(nt, seed, scale=(1, 1, 1))
        sm = c.add(nt, "ShaderNodeTexNoise", -800, 0)
        c.set_in(sm, Scale=5.0, Detail=8.0, Roughness=0.6, Distortion=0.6)
        c.link(nt, v, sm.inputs["Vector"])
        r = c.ramp(nt, [(0.4, c.gray(0.0)), (0.7, c.gray(0.25 * dirt + 0.05))], -500, 0)
        c.link(nt, c.out(sm, "Fac"), r.inputs["Fac"])
        em = c.edge_mask(nt, 0.03, -800, -400)
        mix = c.math_node(nt, "MAXIMUM", c.out(r, "Color"), c.math_node(nt, "MULTIPLY", em, 0.5 * dirt, -300, -400).outputs[0], -200, -200)
        c.link(nt, mix.outputs[0], bsdf.inputs["Roughness"])
    return mat


def build_tumbler(name: str = "tumbler", height: float = 0.11, radius: float = 0.037) -> bpy.types.Object:
    """Thick-bottomed drinking glass as a closed spun profile (a solid glass volume).

    Glass only looks like glass when it has real thickness: the refracting wall,
    the heavy base and the 1.5 mm lip are what read. Spun from a 7-point profile
    with 48 steps, smooth shaded, origin at the base center."""
    import math

    import bmesh

    prof = [(0.0, 0.0), (radius - 0.007, 0.0), (radius - 0.003, 0.004), (radius, height), (radius - 0.0025, height), (radius - 0.0045, 0.015), (0.0, 0.011)]
    bm = bmesh.new()
    vs = [bm.verts.new((r, 0.0, z)) for r, z in prof]
    es = [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=2 * math.pi, steps=48)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum(f.calc_center_median().x * f.normal.x + f.calc_center_median().y * f.normal.y for f in bm.faces if f.calc_center_median().z > height * 0.5) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)  # outward = away from the axis on the upper wall
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    for p in me.polygons:
        p.use_smooth = True
    return o
