"""Build three distance-detail versions of a licensed mature field crop.

Pass the crop source key, extracted glTF, and output directory after --.
Normalize the upright plant from its soil line and preserve source geometry
at high detail. Compress exported GLBs with glTF Transform meshopt/WebP.
Original source packages and license files are archived on original-assets.
"""

import json
import sys
from pathlib import Path

import bpy
from math import pi
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
from kitbash import clean_scene, import_asset, normalize, render_preview, report, weld_by_distance

# crop key -> plant height in meters (soil line to tip)
HEIGHTS = {
    "carrot-foliage": 0.45,
    "tomato-plant": 1.0,
    "corn-plant": 1.6,
    "wheat-grass": 0.85,
}

key, source, output = sys.argv[sys.argv.index("--") + 1 :]
output = Path(output)
output.mkdir(parents=True, exist_ok=True)
clean_scene()
objects = import_asset(source)
if key == "wheat-grass":
    # The downloaded wheat has a rig. Bake its rest geometry for static
    # instancing before changing its upright orientation.
    depsgraph = bpy.context.evaluated_depsgraph_get()
    static_meshes = []
    for obj in objects:
        if obj.type != "MESH":
            continue
        evaluated = obj.evaluated_get(depsgraph)
        mesh = bpy.data.meshes.new_from_object(
            evaluated, preserve_all_data_layers=True, depsgraph=depsgraph
        )
        baked = bpy.data.objects.new("Wheat stalk", mesh)
        bpy.context.collection.objects.link(baked)
        baked.matrix_world = evaluated.matrix_world.copy()
        static_meshes.append(baked)
    for obj in objects:
        bpy.data.objects.remove(obj, do_unlink=True)
    objects = static_meshes
normalize(objects, target_height_m=HEIGHTS[key], long_axis="Z" if key == "wheat-grass" else None)
if key == "wheat-grass":
    # The downloaded stalk is horizontal, with its seed head at the low end
    # after aligning its long axis. Turn the head upward before grounding.
    for obj in objects:
        if obj.type == "MESH":
            obj.data.transform(
                Matrix.Translation((0, 0, HEIGHTS[key])) @ Matrix.Rotation(pi, 4, "X")
            )
            obj.data.update()
meshes = [obj for obj in objects if obj.type == "MESH"]
reports = {}
# (detail, triangle limit or None for full source geometry, longest texture side in px)
for detail, max_triangles, max_texture in (
    ("high", None, 2048),
    ("medium", 4000, 1024),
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
