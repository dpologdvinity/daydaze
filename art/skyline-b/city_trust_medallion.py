"""Refit the archived Meshy City Trust grille with a plain round medallion.

Usage: blender -b --factory-startup --python-exit-code 1 --python
art/skyline-b/city_trust_medallion.py -- SOURCE.glb OUTPUT.glb PREVIEW_DIR
The source is a decoded copy of the archived creative starwell grille.
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector


def sample_metal(material, uv_samples):
    """Carry the original metal's base color into the new sculpted center."""
    nodes = material.node_tree.nodes
    shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    socket = shader.inputs["Base Color"]
    color = tuple(socket.default_value)
    if socket.is_linked:
        texture = socket.links[0].from_node
        if texture.type == "TEX_IMAGE" and texture.image and uv_samples:
            image = texture.image
            width, height = image.size
            pixels = list(image.pixels)
            samples = []
            for u, v in uv_samples:
                x = min(width - 1, max(0, int(u * width)))
                y = min(height - 1, max(0, int(v * height)))
                offset = 4 * (y * width + x)
                samples.append(pixels[offset : offset + 3])
            color = tuple(sorted(row[c] for row in samples)[len(samples) // 2] for c in range(3)) + (1.0,)
    medallion = bpy.data.materials.new("City Trust medallion metal")
    medallion.use_nodes = True
    target = medallion.node_tree.nodes.get("Principled BSDF")
    target.inputs["Base Color"].default_value = color
    target.inputs["Metallic"].default_value = shader.inputs["Metallic"].default_value
    target.inputs["Roughness"].default_value = shader.inputs["Roughness"].default_value
    return medallion


def trim_center(frame):
    """Remove only the circular central motif, retaining the frame and bars."""
    bpy.context.view_layer.objects.active = frame
    frame.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    frame.select_set(False)
    mesh = bmesh.new()
    mesh.from_mesh(frame.data)
    z_min = min(v.co.z for v in mesh.verts)
    z_max = max(v.co.z for v in mesh.verts)
    center = (z_min + z_max) / 2
    # The original star and surrounding ring occupy the central circle. The
    # replacement has the same bounding radius and overlaps the trimmed bars.
    radius = (z_max - z_min) * 0.405
    discarded = [f for f in mesh.faces if math.hypot(f.calc_center_median().x, f.calc_center_median().z - center) < radius]
    uv_layer = mesh.loops.layers.uv.active
    samples = []
    if uv_layer:
        for face in discarded:
            uv = sum((loop[uv_layer].uv for loop in face.loops), Vector((0, 0))) / len(face.loops)
            samples.append(tuple(uv))
    if not discarded or len(discarded) >= len(mesh.faces) * 0.75:
        raise ValueError("Unexpected central motif bounds")
    bmesh.ops.delete(mesh, geom=discarded, context="FACES")
    loose = [vertex for vertex in mesh.verts if not vertex.link_faces]
    bmesh.ops.delete(mesh, geom=loose, context="VERTS")
    mesh.to_mesh(frame.data)
    mesh.free()
    frame.data.update()
    print(f"Trimmed {len(discarded)} central faces, center={center:.4f}, radius={radius:.4f}")
    return center, radius, sample_metal(frame.data.materials[0], samples)


def ring(name, center, radius, thickness, y, material):
    """Make a continuous round iron rim, with no radial points or spokes."""
    bpy.ops.mesh.primitive_torus_add(major_segments=64, minor_segments=10, major_radius=radius, minor_radius=thickness, location=(0, y, center), rotation=(math.pi / 2, 0, 0))
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(material)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def coin(center, radius, material):
    """A shallow round coin face, with a rounded machined edge."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=radius, depth=0.045, location=(0, -0.043, center), rotation=(math.pi / 2, 0, 0))
    obj = bpy.context.object
    obj.name = "City Trust round medallion"
    obj.data.materials.append(material)
    bevel = obj.modifiers.new("Round coin rim", "BEVEL")
    bevel.width = 0.006
    bevel.segments = 3
    bevel.harden_normals = True
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    return obj


def main():
    source, output, previews = map(Path, sys.argv[sys.argv.index("--") + 1 :])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    frame = max(meshes, key=lambda obj: len(obj.data.polygons))
    bpy.ops.object.select_all(action="DESELECT")
    center, radius, material = trim_center(frame)
    ring("Outer circular medallion rim", center, radius - 0.012, 0.026, -0.025, material)
    coin(center, radius - 0.083, material)
    ring("Inner concentric coin border", center, radius - 0.102, 0.012, -0.073, material)
    output.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(output), export_format="GLB", use_selection=False)
    previews.mkdir(parents=True, exist_ok=True)
    # Export first, so the studio lights and ground never enter the game model.
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "lib" / "blender"))
    import kitbash

    kitbash.render_preview(previews / "medallion-angle.png", [obj for obj in bpy.context.scene.objects if obj.type == "MESH"])
    scene = bpy.context.scene
    camera = scene.camera
    camera.location = (0, -3.4, center)
    camera.rotation_euler = (Vector((0, 0, center)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 2.35
    scene.render.filepath = str(previews / "medallion-front.png")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
