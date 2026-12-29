"""Convert Katydid's CC-BY-4.0 Sketchfab fruit-and-vegetable basket.

Download:
  bash scripts/with-env.sh python3 -I art/lib/blender/acquire.py fetch \
      sketchfab:426cae0261f14f518210bd9253d48f80 /tmp/harvest-basket
Build:
  nice -n 19 blender --background --factory-startup --python-exit-code 1 \
      --python art/props/harvest/build_basket.py -- \
      /tmp/harvest-basket/scene.gltf /tmp/harvest-basket.glb \
      /tmp/harvest-basket-preview.png low
  npx -y @gltf-transform/cli@4.5.1 optimize /tmp/harvest-basket.glb \
      public/models/farm/harvest-basket.glb --compress meshopt --texture-compress webp

Build medium and high with the same arguments, substituting the detail name
and output path. Use --simplify false for both. For high, optimize with
--compress false and --texture-compress webp, then run:
  npx -y @gltf-transform/cli@4.5.1 meshopt /tmp/harvest-basket-hi-opt.glb \
      public/models/farm/harvest-basket-high.glb --quantize-position 16
The 16-bit position grid preserves tiny details without degenerate faces.
"""

import json
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
from kitbash import clean_scene, import_asset, normalize, render_preview, report

source, output, preview, detail = sys.argv[sys.argv.index("--") + 1 :]
# detail -> (DECIMATE ratio, longest texture side in px)
ratio, max_texture = {"low": (0.12, 512), "medium": (0.30, 1024), "high": (1.0, 2048)}[detail]

clean_scene()
objects = import_asset(source)
normalize(objects, length_m=0.65)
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

print("BASKET_REPORT " + json.dumps(report(meshes)))
bpy.ops.export_scene.gltf(filepath=output, export_format="GLB", export_animations=False)
render_preview(preview, meshes)
