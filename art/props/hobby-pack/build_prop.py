"""Build game-ready hobby props from the archived Sketchfab glTF sources.

Run Blender with the prop key, extracted scene.gltf, and output directory
after --. Export all three detail levels, retaining all source faces at high.
Compress each resulting GLB with glTF Transform optimize --compress meshopt
--texture-compress webp --simplify false --instance false --flatten false
--palette false --prune-attributes false. The original source ZIPs and licenses
are in the original-assets branch under sketchfab/<uid>. For token, reel and
postcard, use --flatten true --join true to batch their shared material.
"""

import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
from kitbash import clean_scene, import_asset, normalize, render_preview, report

LENGTHS = {
    "token": 0.16,
    "fossil": 0.22,
    "pin": 0.15,
    "button": 0.14,
    "charm": 0.16,
    "camera": 0.20,
    "stamps": 0.18,
    "postcard": 0.24,
    "basket": 0.38,
    "tea-cup": 0.12,
    "pot": 0.28,
    "cutting-board": 0.38,
    "bobber": 0.10,
    "reel": 0.22,
}

key, source, output = sys.argv[sys.argv.index("--") + 1 :]
output = Path(output)
output.mkdir(parents=True, exist_ok=True)
clean_scene()
objects = import_asset(source)
normalize(objects, length_m=LENGTHS[key])
if key == "cutting-board":
    # The downloaded board stands on end; lay the decorated face upward.
    for obj in objects:
        if obj.type == "MESH":
            obj.data.transform(Matrix.Rotation(-math.pi / 2, 4, "Y"))
    normalize(objects, length_m=LENGTHS[key])
meshes = [obj for obj in bpy.data.objects if obj.type == "MESH"]
reports = {}
for detail, max_triangles, max_texture in (
    ("high", None, 2048),
    ("medium", 4000, 1024),
    ("low", 4000 if key == "token" else 900, 512),
):
    triangles = report(meshes)["triangles"]
    if max_triangles is not None and triangles > max_triangles:
        ratio = max_triangles / triangles
        for obj in meshes:
            if len(obj.data.polygons) < 8:
                continue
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
    reports[detail] = report(meshes)
    bpy.ops.export_scene.gltf(
        filepath=str(output / f"{detail}.glb"),
        export_format="GLB",
        export_animations=False,
    )
    if detail in ("high", "low"):
        existing = set(bpy.data.objects)
        render_preview(output / f"{detail}.png", meshes, w=360, h=270)
        for obj in set(bpy.data.objects) - existing:
            bpy.data.objects.remove(obj, do_unlink=True)
(output / "report.json").write_text(json.dumps(reports, indent=2) + "\n")
