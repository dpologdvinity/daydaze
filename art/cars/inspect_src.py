"""Lists the objects, materials and bounds of a downloaded car glTF (dev aid for
art/cars/realistic.py): blender --background --python art/cars/inspect_src.py -- <scene.gltf>"""
import sys

import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=sys.argv[sys.argv.index("--") + 1])
for o in bpy.context.scene.objects:
    if o.type != "MESH":
        continue
    pts = [o.matrix_world @ v.co for v in o.data.vertices]
    lo = [round(min(p[i] for p in pts), 2) for i in range(3)]
    hi = [round(max(p[i] for p in pts), 2) for i in range(3)]
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print("OBJ", o.name[:44], tris, [m.name for m in o.data.materials], lo, hi)
