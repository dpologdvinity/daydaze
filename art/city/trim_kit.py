"""Builds the facade trim kit: a cornice module and two entry doors.

    nice -n 19 blender --background --factory-startup --python-exit-code 1 \
      --python art/city/trim_kit.py -- /tmp/trim

Writes `<out>/cornice.glb` (and gltf-transform's `cornice.opt.glb`, which
scripts copy to public/models/meshy/street/cornice.glb): a 1 m run of
cornice, X along the wall and centered on x = 0, the wall plane at y = 0
(glTF axes: the module projects toward +z, the facade normal, like the
Meshy window units), the bottom of the bed molding at y = 0 and the crown
1 m up. Profile, bottom to top: bed molding, a dentil course (seven
dentils), a frieze, a modillion bracket under the corona, the corona and
a cyma crown. One light stone material: MeshyStreet tints it per use.
realFacade.corniceSpots() places one module per meter along every exposed
face whose recipe has a cornice; the slab cornice stays behind it.

`door-entry.glb`: a walk-up's street door, 1.4 m by 2.4 m: a painted frame,
two leaves with a glass lite over a raised panel, brass kickplates and pull
handles. `door-stoop.glb`: a brownstone's parlor door, 1.8 m by 2.9 m: two
heavy paneled leaves under a transom with muntins, in a molded casing. Both
stand with the wall plane at z = 0, the leaves set 0.12 m in, the bottom of
the frame at y = 0 and x centered; realFacade.doorSpots() puts them where
the facade's painted door quads are.

`utility-pole.glb`: an 11 m street pole (tapered trunk, two crossarms with
pin insulators, a transformer can, a bracket), built first in main().
"""

import os
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "art" / "lib" / "blender"))
from export_pipeline import export_glb  # noqa: E402
from parts import extrude_polygon  # noqa: E402

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/trim"
LENGTH = 1.0

# (out from the wall, up) in meters, counter-clockwise around the section
PROFILE = [
    (0.00, 0.00),
    (0.12, 0.00),
    (0.16, 0.05),
    (0.16, 0.12),
    (0.10, 0.12),  # the dentil course sits back; the dentils project from it
    (0.10, 0.27),
    (0.26, 0.30),  # frieze
    (0.26, 0.55),
    (0.46, 0.58),  # corona
    (0.46, 0.78),
    (0.50, 0.84),  # cyma crown
    (0.56, 0.92),
    (0.58, 1.00),
    (0.00, 1.00),
]
# the modillion bracket's silhouette under the corona, same plane
BRACKET = [
    (0.26, 0.30),
    (0.26, 0.55),
    (0.46, 0.55),
    (0.44, 0.50),
    (0.40, 0.42),
    (0.34, 0.36),
    (0.28, 0.31),
]
# extrude_polygon builds the section in XY and extrudes along +Z; the kit
# wants the run along X, "out" toward -Y (glTF +z) and "up" along Z
SECTION_TO_KIT = Matrix(((0, 0, 1, 0), (-1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def section(points, length, x0, name):
    """Extrude a profile polygon along the kit's length axis, placed at offset x0."""
    obj = extrude_polygon(points, length, name=name)
    obj.data.transform(SECTION_TO_KIT @ Matrix.Translation((0, 0, x0)))
    return obj


def dentil(x):
    """One dentil block of the cornice at position x."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(0.07, 0.12, 0.12), verts=bm.verts)
    # center x, out 0.10..0.22 (toward -Y), up 0.13..0.25
    bmesh.ops.translate(bm, vec=(x, -0.16, 0.19), verts=bm.verts)
    me = bpy.data.meshes.new("dentil")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("dentil", me)
    bpy.context.collection.objects.link(obj)
    return obj


def stone():
    """Warm limestone material for the cornice."""
    mat = bpy.data.materials.new("cornice_stone")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.80, 0.76, 0.68, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.85
    return mat


def pbr(name, rgb, roughness=0.6, metallic=0.0):
    """Principled material with the given linear color, roughness and metallic."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def box(name, size, center, mat, bevel=0.0):
    """An axis-aligned box: `size` (x, out, up), `center` likewise (out
    positive is away from the wall, stored along -Y)."""
    sx, so, su = size
    cx, co, cu = center
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, so, su), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES")
    bmesh.ops.translate(bm, vec=(cx, -co, cu), verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    return obj


def join(parts, name):
    """Join parts into one object called name."""
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    bpy.ops.object.shade_smooth_by_angle(angle=0.6)
    for o in bpy.context.scene.objects:
        o.select_set(False)
    return obj


def leaf(x, w, h, y0, out, paint, glass, lite):
    """A door leaf `w` wide, `h` tall from `y0`, its face at `out`: stiles
    and rails 0.1 m wide, a glass lite in the top `lite` share (0 for a
    second raised panel instead) and a raised panel below."""
    t = 0.045
    parts = [box("leaf", (w, t, h), (x, out - t / 2, y0 + h / 2), paint)]
    rail = 0.1
    inner_w = w - 2 * rail
    if lite > 0:
        gh = (h - 3 * rail) * lite
        gy = y0 + h - rail - gh / 2
        parts.append(box("lite", (inner_w, 0.01, gh), (x, out - t / 2, gy), glass))
        ph = h - 3 * rail - gh
        py = y0 + rail + ph / 2
    else:
        ph = (h - 3 * rail) / 2
        py = y0 + rail + ph / 2
        parts.append(
            box("panel", (inner_w - 0.08, 0.025, ph - 0.08), (x, out + 0.005, py + ph + rail), paint, 0.01)
        )
    parts.append(box("panel", (inner_w - 0.08, 0.025, ph - 0.08), (x, out + 0.005, py), paint, 0.01))
    return parts


def door_entry(paint, glass, brass):
    """1.4 by 2.4: frame, two leaves with lites, kickplates and pulls."""
    w, h, inset = 1.4, 2.4, 0.12
    f = 0.08
    parts = [
        box("jamb", (f, 0.2, h), (-w / 2 + f / 2, 0.0, h / 2), paint),
        box("jamb", (f, 0.2, h), (w / 2 - f / 2, 0.0, h / 2), paint),
        box("head", (w, 0.2, 0.1), (0, 0.0, h - 0.05), paint),
        box("sill", (w, 0.3, 0.03), (0, 0.0, 0.015), brass),
    ]
    lw = (w - 2 * f) / 2
    for side in (-1, 1):
        x = side * lw / 2
        parts += leaf(x, lw - 0.01, h - 0.1 - 0.03, 0.03, -inset, paint, glass, 0.62)
        parts.append(box("kick", (lw - 0.06, 0.004, 0.25), (x, -inset + 0.003, 0.03 + 0.16), brass))
        parts.append(box("pull", (0.025, 0.06, 0.32), (x - side * (lw / 2 - 0.12), -inset + 0.045, 1.05), brass))
    return join(parts, "door-entry")


def door_stoop(paint, glass, brass):
    """1.8 by 2.9: molded casing, two paneled leaves, a transom with muntins."""
    w, h, inset = 1.8, 2.9, 0.12
    f = 0.12
    transom = 0.6
    parts = [
        box("casing", (f, 0.25, h), (-w / 2 + f / 2, 0.0, h / 2), paint, 0.01),
        box("casing", (f, 0.25, h), (w / 2 - f / 2, 0.0, h / 2), paint, 0.01),
        box("head", (w + 0.1, 0.3, 0.14), (0, 0.02, h - 0.07), paint, 0.01),
        box("transom-bar", (w - 2 * f, 0.1, 0.08), (0, -inset + 0.02, h - 0.14 - transom), paint),
        box("transom", (w - 2 * f, 0.01, transom - 0.08), (0, -inset, h - 0.14 - transom / 2 + 0.04), glass),
        box("muntin", (0.03, 0.03, transom - 0.08), (0, -inset + 0.01, h - 0.14 - transom / 2 + 0.04), paint),
        box("muntin", (w - 2 * f, 0.03, 0.03), (0, -inset + 0.01, h - 0.14 - transom / 2 + 0.04), paint),
        box("sill", (w, 0.3, 0.04), (0, 0.0, 0.02), paint),
    ]
    lw = (w - 2 * f) / 2
    lh = h - 0.14 - transom - 0.04 - 0.04
    for side in (-1, 1):
        x = side * lw / 2
        parts += leaf(x, lw - 0.01, lh, 0.04, -inset, paint, glass, 0.0)
        parts.append(box("knob", (0.06, 0.07, 0.06), (x - side * (lw / 2 - 0.1), -inset + 0.05, 1.0), brass))
    return join(parts, "door-stoop")


def utility_pole(wood, steel, ceramic):
    """An 11 m wooden pole: tapered trunk, two crossarms with pin insulators
    near the top, a transformer can on a bracket, a street-light arm."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.16, radius2=0.11, depth=11.0)
    bmesh.ops.translate(bm, vec=(0, 0, 5.5), verts=bm.verts)
    me = bpy.data.meshes.new("trunk")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(wood)
    trunk = bpy.data.objects.new("trunk", me)
    bpy.context.collection.objects.link(trunk)
    parts = [trunk]
    # the crossarms run along x (the kit's x is along the street), at 9.8 and 9.0
    for z in (9.8, 9.0):
        parts.append(box("arm", (2.4, 0.1, 0.12), (0, 0.0, z), wood))
        for x in (-1.0, -0.5, 0.5, 1.0):
            parts.append(box("pin", (0.09, 0.09, 0.16), (x, 0.0, z + 0.14), ceramic, 0.02))
    # the transformer can, hung on the road side (+x, where the yaw points) below the arms
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.26, radius2=0.26, depth=0.9)
    bmesh.ops.translate(bm, vec=(0.42, 0, 7.9), verts=bm.verts)
    me = bpy.data.meshes.new("can")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(steel)
    can = bpy.data.objects.new("can", me)
    bpy.context.collection.objects.link(can)
    parts.append(can)
    parts.append(box("bracket", (0.6, 0.08, 0.08), (0.2, 0.0, 8.4), steel))
    return join(parts, "utility-pole")


def main():
    """Build the cornice and door modules and export their GLBs."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    wood = pbr("pole_wood", (0.30, 0.22, 0.15), 0.92)
    steel = pbr("pole_steel", (0.42, 0.43, 0.42), 0.55, 0.6)
    ceramic = pbr("pole_ceramic", (0.55, 0.56, 0.55), 0.3)
    pole = utility_pole(wood, steel, ceramic)
    info = export_glb([pole], os.path.join(OUT, "utility-pole.glb"))
    print(f"utility-pole: {info['opt_kb']:.1f} KB")
    for o in bpy.context.scene.objects:
        o.select_set(False)
    paint = pbr("door_paint", (0.035, 0.05, 0.045), 0.45)
    walnut = pbr("door_walnut", (0.16, 0.085, 0.045), 0.5)
    glass = pbr("door_glass", (0.04, 0.05, 0.06), 0.12, 0.4)
    brass = pbr("door_brass", (0.62, 0.47, 0.22), 0.35, 1.0)
    for name, obj in (
        ("door-entry", door_entry(paint, glass, brass)),
        ("door-stoop", door_stoop(walnut, glass, brass)),
    ):
        tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
        info = export_glb([obj], os.path.join(OUT, f"{name}.glb"))
        print(f"{name}: {tris} tris, {info['opt_kb']:.1f} KB")
    for o in bpy.context.scene.objects:  # the exported doors stay selected
        o.select_set(False)
    parts = [section(PROFILE, LENGTH, -LENGTH / 2, "cornice")]
    parts.append(section(BRACKET, 0.12, -0.06, "bracket"))
    for i in range(7):
        parts.append(dentil(-0.42 + i * 0.14))
    mat = stone()
    for p in parts:
        p.data.materials.append(mat)
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = "cornice"
    bpy.ops.object.shade_smooth_by_angle(angle=0.6)
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    info = export_glb([obj], os.path.join(OUT, "cornice.glb"))
    print(f"cornice: {tris} tris, {info}")


main()
