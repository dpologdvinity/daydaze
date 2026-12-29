"""Build the sidewalk food display table at its real dimensions in meters.

Run with Blender: blender -b -t 1 --factory-startup --python-exit-code 1
    --python art/street/build_market_table.py
"""

from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, metallic, roughness):
    """Principled material with the given linear color, metallic and roughness."""
    result = bpy.data.materials.new(name)
    result.diffuse_color = (*color, 1)
    result.use_nodes = True
    shader = result.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    return result


wood = material("Weathered wood", (0.28, 0.14, 0.065), 0, 0.82)
metal = material("Painted steel", (0.13, 0.15, 0.16), 0.4, 0.62)


def box(name, location, dimensions, surface, bevel):
    """Add a beveled box of the given dimensions in meters with a surface material."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(surface)
    edges = obj.modifiers.new("Rounded edges", "BEVEL")
    edges.width = bevel
    edges.segments = 1
    bpy.ops.object.modifier_apply(modifier=edges.name)


# Flat planked top, 1.65 x 0.92, upper surface exactly 0.85 from the ground.
for i in range(5):
    box("Top plank", (0, (i - 2) * 0.185, 0.8225), (1.65, 0.18, 0.055), wood, 0.005)
for x in [-0.71, 0.71]:
    for y in [-0.36, 0.36]:
        box("Steel leg", (x, y, 0.4), (0.05, 0.05, 0.8), metal, 0.004)
        box("Rubber foot", (x, y, 0.015), (0.075, 0.075, 0.03), metal, 0.003)
    box("Cross rail", (x, 0, 0.76), (0.05, 0.77, 0.055), metal, 0.004)
for y in [-0.36, 0.36]:
    box("Long rail", (0, y, 0.76), (1.47, 0.05, 0.055), metal, 0.004)
    box("Lower brace", (0, y, 0.23), (1.47, 0.025, 0.035), metal, 0.003)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.join()
bpy.context.object.name = "Street market display table"
bpy.ops.export_scene.gltf(
    filepath=str(ROOT / "public/models/meshy/street/vendor-market-table.glb"),
    export_format="GLB",
)
