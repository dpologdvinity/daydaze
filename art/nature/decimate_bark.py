"""Decimate the opaque (bark) meshes of a GLB in Blender, keeping the leaf cards.
Used for far-detail twins whose bark meshopt cannot simplify.
blender --background --factory-startup --python-exit-code 1 --python decimate_bark.py -- in.glb out.glb ratio"""
import bpy, sys
# args after `--`: input glb, output glb, DECIMATE ratio (0..1) applied to every non-leaf mesh
inp, out, ratio = sys.argv[sys.argv.index("--") + 1:][:3]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=inp)
for o in list(bpy.context.scene.objects):
    if o.type != "MESH":
        continue
    mat = o.active_material
    if mat and mat.name.startswith("Leaves"):
        continue  # leaf cards stay
    mod = o.modifiers.new("dec", "DECIMATE")
    mod.ratio = float(ratio)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier="dec")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True)
