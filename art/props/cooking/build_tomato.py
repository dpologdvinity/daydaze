"""Build Abby Crawford's CC-BY-4.0 Sketchfab Heirloom Tomato.

Source UID: 72f284b2cbfd4a2192e35764195b4ae7. Run Blender with source,
output GLB, preview PNG, and detail (low, medium, or high) after --.
Keep the scan's full source geometry in the high version.
"""

import json
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
from kitbash import clean_scene, import_asset, normalize, render_preview, report

source, output, preview, detail = sys.argv[sys.argv.index("--") + 1 :]
# detail -> (DECIMATE ratio, longest texture side in px)
ratio, max_texture = {"low": (0.12, 512), "medium": (0.40, 1024), "high": (1.0, 2048)}[detail]

clean_scene()
objects = import_asset(source)
normalize(objects, length_m=0.16)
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

print("TOMATO_REPORT " + json.dumps(report(meshes)))
bpy.ops.export_scene.gltf(filepath=output, export_format="GLB", export_animations=False)
render_preview(preview, meshes)
