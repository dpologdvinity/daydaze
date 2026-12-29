# Convert Quaternius' CC0 sailboat from the downloaded Ships pack to glTF.
#
# Early marina script, kept for the sailboat only (the fleet is built by build_fleet.py).
#   blender --background --factory-startup --python art/marina/build_ships.py
# Input: the Ships FBX pack unpacked under /tmp/daydaze-city/q (see `root` below).
# Output: /tmp/daydaze-marina/BoatWSail.glb, with every material forced opaque (the FBX ships
# translucent materials) and dithered blending, ready for gltf-transform optimize.
import bpy
from pathlib import Path

root = Path('/tmp/daydaze-city/q/Ships_by__Quaternius/Ships by @Quaternius/FBX')
out = Path('/tmp/daydaze-marina')
out.mkdir(exist_ok=True)
for name in ('BoatWSail',):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.fbx(filepath=str(root / (name + '.fbx')))
    for material in bpy.data.materials:
        material.diffuse_color[3] = 1.0
        if material.use_nodes:
            shader = material.node_tree.nodes.get('Principled BSDF')
            if shader:
                shader.inputs['Alpha'].default_value = 1.0
        material.surface_render_method = 'DITHERED'
    bpy.ops.export_scene.gltf(filepath=str(out / (name + '.glb')), export_format='GLB')
