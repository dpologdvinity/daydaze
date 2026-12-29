"""Convert licensed Sketchfab foods to grounded, distance-detail dish models.

Pass a food key, extracted glTF and output directory after --. The high
variant retains the source geometry; medium and low keep smaller textures
and simpler meshes. Compress the GLBs with glTF Transform meshopt/WebP.
Original download packages and licenses live on original-assets.
"""

import json
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
from kitbash import clean_scene, import_asset, normalize, render_preview, report, weld_by_distance

# dish key -> longest dimension in meters
LENGTHS = {
    "toast": 0.16,
    "plate": 0.30,
    "tomato-salad": 0.28,
    "carrot-soup": 0.24,
    "pepper-flatbread": 0.30,
    "strawberry-tart": 0.27,
    "roast-vegetables": 0.28,
    "garden-salsa": 0.24,
}

key, source, output = sys.argv[sys.argv.index("--") + 1 :]
output = Path(output)
output.mkdir(parents=True, exist_ok=True)
clean_scene()
objects = import_asset(source)
normalize(objects, length_m=LENGTHS[key])
if key == "toast":
    # The source bread has a plain crumb face. Tint it for the finished toast.
    material = bpy.data.materials.get("Material")
    if material and material.node_tree:
        for node in material.node_tree.nodes:
            if node.type == "BSDF_PRINCIPLED":
                node.inputs["Base Color"].default_value = (0.57, 0.32, 0.14, 1.0)

meshes = [obj for obj in objects if obj.type == "MESH"]
reports = {}
# (detail, triangle limit or None for full source geometry, longest texture side in px)
for detail, max_triangles, max_texture in (
    ("high", None, 2048),
    ("medium", 5000, 1024),
    ("low", 1200, 512),
):
    triangles = report(meshes)["triangles"]
    if max_triangles is not None and triangles > max_triangles:
        if detail == "medium":
            for obj in meshes:
                weld_by_distance(obj)
            triangles = report(meshes)["triangles"]
        ratio = min(1.0, max_triangles / triangles)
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
