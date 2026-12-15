"""Quick look at a built car GLB (dev aid, not part of the build): renders a
front and a rear three-quarter view with Workbench into <out-prefix>-f.png and
-r.png. Wheels are not placed (the client instances them), so only the body shows.

    blender --background --factory-startup --python art/cars/preview.py -- <car.glb> <out-prefix>
"""
import math
import sys

import bpy
from mathutils import Vector

src, prefix = sys.argv[sys.argv.index("--") + 1 :]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
scene = bpy.context.scene
scene.render.engine = "BLENDER_WORKBENCH"
scene.render.resolution_x, scene.render.resolution_y = 900, 560
shade = scene.display.shading
shade.light = "STUDIO"
shade.color_type = "VERTEX"
shade.show_cavity = False
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
scene.collection.objects.link(cam)
scene.camera = cam
for tag, ang in (("f", -35), ("r", 215)):
    a = math.radians(ang)
    cam.location = (math.sin(a) * 7.5, -math.cos(a) * 7.5, 2.6)
    cam.rotation_euler = (Vector((0, 0, 0.7)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = f"{prefix}-{tag}.png"
    bpy.ops.render.render(write_still=True)
