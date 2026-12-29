"""Build Juliana Mills' CC-BY-4.0 Sketchfab Gold Trophy for the zoo.

Source UID: a0dfdd95d7bf4de0903df5737c85b392. Run Blender with source,
output GLB, preview PNG, and detail (low, medium, or high) after --.
Preserve full geometry for high detail and retain the original texture maps.
"""

import json
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
from kitbash import clean_scene, import_asset, normalize, render_preview, report

source, output, preview, detail = sys.argv[sys.argv.index("--") + 1 :]
# detail -> (DECIMATE ratio, longest texture side in px)
ratio, max_texture = {"low": (0.12, 512), "medium": (0.45, 1024), "high": (1.0, 2048)}[detail]

clean_scene()
objects = import_asset(source)
normalize(objects, target_height_m=0.55)
meshes = [obj for obj in bpy.data.objects if obj.type == "MESH"]
if ratio < 1:
    for obj in meshes:
        bpy.context.view_layer.objects.active = obj
        modifier = obj.modifiers.new("Game mesh", "DECIMATE")
        modifier.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=modifier.name)

for img in bpy.data.images:
    width, height = img.size
    if max(width, height) > max_texture:
        factor = max_texture / max(width, height)
        img.scale(max(1, round(width * factor)), max(1, round(height * factor)))
        img.pack()

print("TROPHY_REPORT " + json.dumps(report(meshes)))
bpy.ops.export_scene.gltf(filepath=output, export_format="GLB", export_animations=False)
render_preview(preview, meshes)
