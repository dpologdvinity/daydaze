"""Recipe: a simple car body from a side-silhouette blockout (Blender 5.3).

Workflow (as vehicle modelers do it): draw the side profile as a polygon,
extrude it across the width, taper the greenhouse (cabin narrows toward the
roof), subdivide for a soft body, then cut wheel arches (cylinder Boolean),
door/hood/trunk panel gaps (thin Boolean cutters), add glass as a separate
inset shell and lights as small emissive blocks. Dimensions are real-world
(a compact car: 4.2 x 1.8 x 1.45 m, wheelbase 2.6 m, wheel radius 0.32 m).
Returns a dict of objects so each part can take its own material; the body has
two slots (0 paint, 1 glass).
"""

from __future__ import annotations

import math

import bmesh
import bpy



def _profile_mesh(name: str, pts: list[tuple[float, float]], width: float, taper: float, belt_z: float) -> bpy.types.Object:
    """Extrude a side profile (x, z) across Y, narrowing verts above belt_z by `taper`."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, -width / 2, z)) for x, z in pts]
    face = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    new_verts = [v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=new_verts, vec=(0, width, 0))
    for v in bm.verts:
        if v.co.z > belt_z:
            t = min(1.0, (v.co.z - belt_z) / 0.5)
            v.co.y *= 1.0 - taper * t
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def _boolean(target: bpy.types.Object, cutter: bpy.types.Object) -> None:
    """Subtract cutter from target with an exact Boolean and apply it."""
    bpy.context.view_layer.objects.active = target
    m = target.modifiers.new("Cut", "BOOLEAN")
    m.operation, m.solver, m.object = "DIFFERENCE", "EXACT", cutter
    bpy.ops.object.modifier_apply(modifier="Cut")


def build_car_body(length: float = 4.2, width: float = 1.8, height: float = 1.45, wheelbase: float = 2.6, wheel_radius: float = 0.32) -> dict[str, bpy.types.Object]:
    """Build body, glass, 4 wheels and lights. Keys: body, wheel_fl/fr/rl/rr, headlights, taillights.

    Raises ValueError for proportions that cannot work (wheelbase >= length)."""
    if wheelbase >= length * 0.8 or height < wheel_radius * 3:
        raise ValueError("implausible proportions")
    L, H, W = length, height, width
    x0 = -L / 2
    # Side silhouette, front at +X. Ground clearance 0.14; belt line 0.95; roof H.
    pts = [
        (x0, 0.28), (x0 + 0.05, 0.14), (L / 2 - 0.05, 0.14), (L / 2, 0.30), (L / 2 - 0.02, 0.62),
        (L / 2 - 0.35, 0.74), (L / 2 - 0.95, 0.80), (L / 2 - 1.15, 0.95), (L / 2 - 1.55, H - 0.02),
        (x0 + 1.15, H), (x0 + 0.45, 0.98), (x0 + 0.12, 0.86), (x0, 0.60),
    ]
    body = _profile_mesh("body", pts, W, 0.18, 0.95)
    # Soften: bevel then subsurf-lite (crease-free: keep silhouette tight with a small bevel width).
    bpy.context.view_layer.objects.active = body
    bv = body.modifiers.new("Bevel", "BEVEL")
    bv.width, bv.segments, bv.limit_method, bv.angle_limit = 0.06, 4, "ANGLE", math.radians(25)
    bpy.ops.object.modifier_apply(modifier="Bevel")

    ax_f, ax_r = L / 2 - 0.85, L / 2 - 0.85 - wheelbase
    z_w = wheel_radius
    parts: dict[str, bpy.types.Object] = {"body": body}
    # Wheel arches: cylinders along Y, slightly bigger than the tire.
    for tag, ax in (("f", ax_f), ("r", ax_r)):
        for side, sy in (("l", 1), ("r", -1)):
            bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=wheel_radius + 0.07, depth=0.5, location=(ax, sy * (W / 2 - 0.1), z_w), rotation=(math.pi / 2, 0, 0))
            cut = bpy.context.active_object
            _boolean(body, cut)
            bpy.data.objects.remove(cut, do_unlink=True)
            bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=wheel_radius, depth=0.22, location=(ax, sy * (W / 2 - 0.2), z_w), rotation=(math.pi / 2, 0, 0))
            w = bpy.context.active_object
            w.name = f"wheel_{tag}{side}"
            bv2 = w.modifiers.new("Bevel", "BEVEL")
            bv2.width, bv2.segments = 0.03, 3
            bpy.ops.object.modifier_apply(modifier="Bevel")
            parts[w.name] = w
    # Panel gaps: thin vertical door lines and hood/trunk lines on both sides/top.
    gap, gd = 0.004, 0.006
    for sy in (1, -1):
        for gx in (L / 2 - 1.2, L / 2 - 2.05, x0 + 1.0):
            bpy.ops.mesh.primitive_cube_add(location=(gx, sy * W / 2, 0.62))
            cc = bpy.context.active_object
            cc.scale = (gap / 2, gd, 0.3)
            bpy.ops.object.transform_apply(scale=True)
            _boolean(body, cc)
            bpy.data.objects.remove(cc, do_unlink=True)
    for gx in (L / 2 - 0.95, x0 + 0.55):  # hood and trunk shut lines across the top
        bpy.ops.mesh.primitive_cube_add(location=(gx, 0, 0.8))
        cc = bpy.context.active_object
        cc.scale = (gap / 2, W * 0.45, gd)
        bpy.ops.object.transform_apply(scale=True)
        _boolean(body, cc)
        bpy.data.objects.remove(cc, do_unlink=True)
    for o in (body, *[v for k, v in parts.items() if k.startswith("wheel")]):
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))

    # Glass: faces of the greenhouse (above the belt line, not roof, not pillars) get slot 1.
    me = body.data
    me.materials.append(None)
    me.materials.append(None)
    pillar_x = L / 2 - 2.1
    for p in me.polygons:
        cen = p.center
        if cen.z > 0.99 and abs(p.normal.z) < 0.8 and x0 + 0.6 < cen.x < L / 2 - 1.25 and abs(cen.x - pillar_x) > 0.09:
            p.material_index = 1
    # Lights.
    def block(nm: str, loc: tuple[float, float, float], size: tuple[float, float, float]) -> bpy.types.Object:
        bpy.ops.mesh.primitive_cube_add(location=loc)
        o = bpy.context.active_object
        o.name = nm
        o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
        bpy.ops.object.transform_apply(scale=True)
        return o

    heads = [block(f"head{i}", (L / 2 - 0.03, s * 0.6, 0.55), (0.04, 0.34, 0.1)) for i, s in enumerate((1, -1))]
    tails = [block(f"tail{i}", (x0 + 0.02, s * 0.62, 0.7), (0.04, 0.4, 0.1)) for i, s in enumerate((1, -1))]
    parts["headlights"], parts["taillights"] = heads[0], tails[0]
    for extra in (heads[1], tails[1]):
        parts[extra.name] = extra
    return parts
