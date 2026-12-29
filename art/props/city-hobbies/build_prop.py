"""Export three static detail levels from an archived city hobby source.

Run Blender with the extracted scene.gltf, longest dimension in meters, and
output folder after -- (optionally followed by medium and low triangle limits). The high version keeps all source faces. Original ZIPs
are in original-assets under sketchfab/city-hobbies-2026-12-24.
"""

import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
from kitbash import clean_scene, import_asset, normalize, render_preview, report, weld_by_distance

source, length, folder, *limits = sys.argv[sys.argv.index("--") + 1 :]
medium_limit, low_limit = map(int, limits) if limits else (8000, 4500)
output = Path(folder)
output.mkdir(parents=True, exist_ok=True)
clean_scene()
meshes = import_asset(source)
normalize(meshes, length_m=float(length))
# (detail, triangle limit or None for full source geometry, longest texture side in px)
for detail, limit, texture in (
    ("high", None, 2048),
    ("medium", medium_limit, 1024),
    ("low", low_limit, 512),
):
    if detail == "medium":
        for mesh in meshes:
            if mesh.type == "MESH":
                weld_by_distance(mesh)
    triangles = report(meshes)["triangles"]
    if limit is not None and triangles > limit:
        reducible = [mesh for mesh in meshes if mesh.type == "MESH" and len(mesh.data.polygons) >= 8]
        reserved = triangles - report(reducible)["triangles"]
        if reserved >= limit or not reducible:
            raise ValueError(f"{detail}: small meshes already require {reserved} triangles")
        ratio = (limit - reserved) / (triangles - reserved)
        for mesh in reducible:
            bpy.context.view_layer.objects.active = mesh
            modifier = mesh.modifiers.new("Game detail", "DECIMATE")
            modifier.ratio = ratio
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        exported = report(meshes)["triangles"]
        if exported > limit:
            raise ValueError(f"{detail}: exported {exported} triangles, limit {limit}")
    for image in bpy.data.images:
        width, height = image.size
        if max(width, height) > texture:
            factor = texture / max(width, height)
            image.scale(max(1, round(width * factor)), max(1, round(height * factor)))
            image.pack()
    bpy.ops.export_scene.gltf(
        filepath=str(output / f"{detail}.glb"),
        export_format="GLB",
        export_animations=False,
    )
    print(detail, report(meshes))
    if detail in ("high", "low"):
        existing = set(bpy.data.objects)
        render_preview(output / f"{detail}.png", meshes, w=420, h=320)
        for obj in set(bpy.data.objects) - existing:
            bpy.data.objects.remove(obj, do_unlink=True)

