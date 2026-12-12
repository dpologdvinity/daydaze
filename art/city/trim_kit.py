"""Builds the facade trim kit: a classical sheet-metal cornice module.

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
    obj = extrude_polygon(points, length, name=name)
    obj.data.transform(SECTION_TO_KIT @ Matrix.Translation((0, 0, x0)))
    return obj


def dentil(x):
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
    mat = bpy.data.materials.new("cornice_stone")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.80, 0.76, 0.68, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.85
    return mat


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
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
