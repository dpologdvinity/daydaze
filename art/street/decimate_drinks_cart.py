"""Preserve the Vietnamese drinks cart's panels, frame and glass in its LOD.

Called by pack_street_food_extras.py with the original GLB and an output path.
"""

import math
import sys

import bpy

source, output = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)

for obj in bpy.context.scene.objects:
    if obj.type != "MESH":
        continue
    bpy.context.view_layer.objects.active = obj
    planar = obj.modifiers.new("Preserve planar panels", "DECIMATE")
    planar.decimate_type = "DISSOLVE"
    planar.angle_limit = math.radians(5)
    planar.delimit = {"MATERIAL", "UV", "NORMAL"}
    bpy.ops.object.modifier_apply(modifier=planar.name)
    obj.data.calc_loop_triangles()

    distance = obj.modifiers.new("Distance geometry", "DECIMATE")
    distance.ratio = min(1, 1700 / len(obj.data.loop_triangles))
    bpy.ops.object.modifier_apply(modifier=distance.name)

bpy.ops.export_scene.gltf(filepath=output, export_format="GLB")
