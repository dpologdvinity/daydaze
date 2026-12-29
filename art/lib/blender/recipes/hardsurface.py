"""Recipe: hard-surface panel with groove cuts, screws, hinge and handle (Blender 5.3).

Expert workflow in code: block out with a plain slab; cut panel lines with an
EXACT Boolean (thin box cutters), THEN bevel with an angle limit so every cut
edge catches a highlight (bevel after boolean is the order that matters);
harden normals with shade_smooth_by_angle; add fasteners as small instanced-
looking meshes joined in. Dimensions follow real parts: groove 4 mm wide and
3 mm deep, bevel 1.5 mm x 3 segments, screw head 12 mm.
"""

from __future__ import annotations

import bpy
import math
from mathutils import Vector

from . import common as c


def _cutter(name: str, size: tuple[float, float, float], loc: tuple[float, float, float]) -> bpy.types.Object:
    """Box cutter object of the given size at loc, scale applied, for Boolean grooves."""
    bpy.ops.mesh.primitive_cube_add(location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    bpy.ops.object.transform_apply(scale=True)
    return o


def _cylinder(name: str, r: float, depth: float, loc: tuple[float, float, float], rot: tuple[float, float, float] = (0, 0, 0), verts: int = 24) -> bpy.types.Object:
    """Cylinder object (screw, hinge pin) of radius r and depth at loc with rotation rot."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    return o


def _join(objs: list[bpy.types.Object]) -> bpy.types.Object:
    """Join objs into one object (the first becomes active)."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    return bpy.context.active_object


def build_panel(name: str = "panel", width: float = 0.8, height: float = 0.5, thick: float = 0.03, cols: int = 2, rows: int = 2, groove: float = 0.004, groove_depth: float = 0.003, bevel: float = 0.0015) -> bpy.types.Object:
    """Slab (X width, Z height, Y thick, front face toward -Y) with a groove grid,
    4 corner screws, a left-edge hinge and a handle. Returns one joined mesh with
    the Bevel applied after the Boolean; modifiers are applied (bake-ready)."""
    if cols < 1 or rows < 1:
        raise ValueError("cols and rows must be >= 1")
    slab = c.beveled_box(name, (width, thick, height), bevel * 2, (0, 0, height / 2))
    slab.modifiers.clear()  # we add our own ordered stack below
    front = -thick / 2
    cutters: list[bpy.types.Object] = []
    for i in range(1, cols):
        x = -width / 2 + i * width / cols
        cutters.append(_cutter(f"cutv{i}", (groove, groove_depth * 2, height * 0.96), (x, front, height / 2)))
    for j in range(1, rows):
        z = j * height / rows
        cutters.append(_cutter(f"cuth{j}", (width * 0.96, groove_depth * 2, groove), (0, front, z)))
    # inset border groove: four thin cutters
    m = 0.04
    for nm, sz, loc in (
        ("bt", (width - 2 * m, groove_depth * 2, groove), (0, front, height - m)),
        ("bb", (width - 2 * m, groove_depth * 2, groove), (0, front, m)),
        ("bl", (groove, groove_depth * 2, height - 2 * m), (-width / 2 + m, front, height / 2)),
        ("br", (groove, groove_depth * 2, height - 2 * m), (width / 2 - m, front, height / 2)),
    ):
        cutters.append(_cutter(nm, sz, loc))
    # One Boolean per cutter: EXACT mishandles a single joined mesh whose
    # cutters overlap each other (it returned a near-empty slab on 5.3).
    bpy.context.view_layer.objects.active = slab
    for cut in cutters:
        bo = slab.modifiers.new("Cut", "BOOLEAN")
        bo.operation, bo.solver, bo.object = "DIFFERENCE", "EXACT", cut
        bpy.ops.object.modifier_apply(modifier="Cut")
        bpy.data.objects.remove(cut, do_unlink=True)
    bv = slab.modifiers.new("Bevel", "BEVEL")
    bv.width, bv.segments, bv.limit_method, bv.angle_limit = bevel, 3, "ANGLE", math.radians(30)
    bv.harden_normals = True
    bpy.ops.object.modifier_apply(modifier="Bevel")

    parts = [slab]
    # screws (12 mm head, slot) in the corners
    for sx in (-1, 1):
        for sz in (0, 1):
            p = (sx * (width / 2 - 0.02), front - 0.0015, 0.02 + sz * (height - 0.04))
            head = _cylinder("screw", 0.006, 0.004, p, (math.pi / 2, 0, 0), 20)
            slot = _cutter("slot", (0.009, 0.003, 0.0018), (p[0], p[1] - 0.0012, p[2]))
            slot.rotation_euler[1] = (sx + sz) * 0.7
            parts += [head]
            bpy.data.objects.remove(slot, do_unlink=True)
    # hinge: barrel + two leaves on the left edge
    hx = -width / 2 - 0.006
    for k, hz in enumerate((height * 0.2, height * 0.8)):
        parts.append(_cylinder(f"barrel{k}", 0.008, 0.07, (hx, front - 0.004, hz), (0, 0, 0), 20))
        parts.append(_cutter(f"leaf{k}", (0.05, 0.003, 0.06), (hx + 0.025, front - 0.0015, hz)))
    # handle: two posts and a bar on the right
    for k, hz in enumerate((height * 0.42, height * 0.58)):
        parts.append(_cylinder(f"post{k}", 0.006, 0.03, (width / 2 - 0.07, front - 0.015, hz), (math.pi / 2, 0, 0), 16))
    parts.append(_cylinder("bar", 0.008, height * 0.16 + 0.02, (width / 2 - 0.07, front - 0.03, height * 0.5), (0, 0, 0), 16))
    out = _join(parts)
    out.name = name
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)  # origin to world 0 (joined mesh took the slab origin)
    out.data.materials.clear()  # joining leaves an empty slot 0 that would shadow your material
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
    return out


def surface_stats(obj: bpy.types.Object) -> dict[str, float]:
    """Triangle count and bounding size, handy for budget asserts."""
    me = obj.data
    me.calc_loop_triangles()
    d = Vector(obj.dimensions)
    return {"tris": float(len(me.loop_triangles)), "x": d.x, "y": d.y, "z": d.z}


def make_painted_panel_material(color: str = "3d5a45", wear: float = 0.7, seed: int = 1) -> bpy.types.Material:
    """Satin enamel over steel: edge chipping to bare metal, grime pooled in grooves.

    Enamel = dielectric (metallic 0, roughness 0.45, coat 0.3). Wear mask = Bevel-node
    edge mask broken up by fine noise; where it is on, the surface flips to metallic
    steel (gray, rough 0.35). Ambient-occlusion (Cycles) darkens the cuts so panel
    lines read even under flat light."""
    mat = c.new_material(f"painted_panel_{color}")
    nt = mat.node_tree
    bsdf = c.principled(mat)
    paint = c.hexc(color)
    em = c.edge_mask(nt, 0.004, -900, -600)
    nz = c.add(nt, "ShaderNodeTexNoise", -900, -950)
    c.set_in(nz, Scale=180.0, Detail=6.0, Roughness=0.65)
    c.link(nt, c.coords(nt, seed, scale=(1, 1, 1)), nz.inputs["Vector"])
    broken = c.add(nt, "ShaderNodeMath", -500, -700, operation="MULTIPLY")
    c.link(nt, em, broken.inputs[0])
    nr = c.ramp(nt, [(0.35, c.gray(0.0)), (0.55, c.gray(1.0))], -700, -950)
    c.link(nt, c.out(nz, "Fac"), nr.inputs["Fac"])
    c.link(nt, c.out(nr, "Color"), broken.inputs[1])
    mask = c.math_node(nt, "MULTIPLY", broken.outputs[0], wear * 4.0, -300, -700, clamp=True)
    ao = c.add(nt, "ShaderNodeAmbientOcclusion", -700, 300)
    ao.inputs["Distance"].default_value = 0.01
    paint_dark = c.mix_color(nt, paint, (paint[0] * 0.35, paint[1] * 0.35, paint[2] * 0.35, 1.0), c.math_node(nt, "SUBTRACT", 1.0, ao.outputs["AO"], -500, 300, clamp=True).outputs[0], "MIX", -300, 300)
    col = c.mix_color(nt, c.out(paint_dark, "Result_Color"), c.gray(0.55), mask.outputs[0], "MIX", 0, 300)
    c.link(nt, c.out(col, "Result_Color"), bsdf.inputs["Base Color"])
    c.link(nt, mask.outputs[0], bsdf.inputs["Metallic"])
    rr = c.math_node(nt, "MULTIPLY_ADD", mask.outputs[0], -0.12, -0, 0)
    rr.inputs[2].default_value = 0.45
    c.link(nt, rr.outputs[0], bsdf.inputs["Roughness"])
    c.set_in(bsdf, Coat_Weight=0.3, Coat_Roughness=0.2)
    return mat
