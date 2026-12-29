"""Prepare the owner's Sketchfab street-food GLBs for the city prop renderer.

Run from a worktree with the original downloads in the main checkout:
    nice -n 19 blender -b -t 2 --factory-startup --python-exit-code 1 \
        --python art/street/import_street_food.py -- /tmp/street-food
Then run art/street/pack-street-food.sh /tmp/street-food.
Flags after the output dir: --only <name> builds one model; --direct-low builds only the DIRECT_DISTANCE far
twins straight from the sources; --atlas-only rebuilds just the atlased -lo twins from the near GLBs already in
the output dir. The sources are the owner's downloads under local-assets/downloads/street-food (never committed).
The close models keep the source PBR textures. The distance models sample
the original base-color textures into one atlas shared by opaque and blended parts.
"""

import math
from pathlib import Path
import subprocess
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
COMMON = Path(subprocess.check_output(
    ["git", "rev-parse", "--git-common-dir"], cwd=ROOT, text=True
).strip())
SOURCE = (ROOT / COMMON).resolve().parent / "local-assets/downloads/street-food"
OUTPUT = Path(sys.argv[sys.argv.index("--") + 1])

# Blender -Y is glTF +Z, the cart's service side and the parked van's nose.
MODELS = {
    "ny-hotdog-cart": ("new_york_hot_dog_cart.glb", -90, 2.3, 6000),
    "avika-grill": ("avika_street_food_cart.glb", 0, 2.3, 6500),
    "hotdog-van": ("hotdog.glb", 0, 3.2, 8500),
    "icecream-van": ("ice_cream_truck.glb", 59, 3.5, 6500),
}

# Simplify the source objects separately before joining their textures into an
# atlas. A second aggressive reduction of the joined meshes can tear apart
# vehicle panels, curved canopies, wheels and food containers.
DIRECT_DISTANCE = {
    "avika-grill": ("avika_street_food_cart.glb", 0, 2.3, 1650, 24),
    "hotdog-van": ("hotdog.glb", 0, 3.2, 1700, 24),
    "icecream-van": ("ice_cream_truck.glb", 59, 3.5, 2450, 24),
    "coffee-cart": ("coffee-cart-1a97f8/scene.gltf", 0, 2.3, 2400, 18),
    "kokorec-cart": ("street_food_vendor_challenge_-_kokorec.glb", 0, 2.2, 2400, 16),
}


def meshes():
    """All mesh objects in the scene."""
    return [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]


def triangles(obj):
    """Triangle count of one mesh object."""
    return sum(len(face.vertices) - 2 for face in obj.data.polygons)


def normalize(objects, yaw, height):
    """Bake object transforms, rotate by yaw degrees and scale to the target height."""
    rotation = Matrix.Rotation(math.radians(yaw), 4, "Z")
    for obj in objects:
        world = rotation @ obj.matrix_world
        obj.parent = None
        obj.data.transform(world)
        obj.matrix_world = Matrix.Identity(4)
    points = [vertex.co for obj in objects for vertex in obj.data.vertices]
    lower = Vector([min(p[i] for p in points) for i in range(3)])
    upper = Vector([max(p[i] for p in points) for i in range(3)])
    center = (lower + upper) / 2
    center.z = lower.z
    scale = height / (upper.z - lower.z)
    for obj in objects:
        obj.data.transform(Matrix.Scale(scale, 4) @ Matrix.Translation(-center))
    print("Normalized size:", tuple((upper - lower) * scale), flush=True)


def reduce(objects, target, minimum):
    """Decimate objects so their total approaches target triangles, never below minimum each."""
    total = sum(triangles(obj) for obj in objects)
    for obj in objects:
        count = triangles(obj)
        if count <= minimum:
            continue
        ratio = max(minimum / count, target / total)
        if ratio >= 1:
            continue
        bpy.context.view_layer.objects.active = obj
        mod = obj.modifiers.new("Street distance", "DECIMATE")
        mod.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=mod.name)


def color_image(socket):
    """Find the image feeding a color socket (including glTF's factor mix)."""
    for link in socket.links:
        node = link.from_node
        if node.type == "TEX_IMAGE" and node.image:
            return node.image
        for input_socket in node.inputs:
            image = color_image(input_socket)
            if image:
                return image
    return None


def atlas_material(objects):
    """Retain food, stripes, signs and translucent surfaces in the distance atlas."""
    for obj in objects:
        if obj.data.uv_layers.active is None:
            obj.data.uv_layers.new(name="Street atlas UV")
    materials = sorted(
        {mat for obj in objects for mat in obj.data.materials}, key=lambda mat: mat.name
    )
    grid = math.ceil(math.sqrt(len(materials)))
    tile = 1024 // grid
    padding = 4
    usable = tile - padding * 2
    atlas = np.ones((1024, 1024, 4), dtype=np.float32)
    transparent = set()

    for index, material in enumerate(materials):
        loops = [
            (obj.data.uv_layers.active, loop)
            for obj in objects
            for face in obj.data.polygons
            if obj.data.materials[face.material_index] == material
            for loop in face.loop_indices
        ]
        if not loops:
            continue
        uv = np.array([layer.data[loop].uv[:] for layer, loop in loops])
        lower = np.minimum(uv.min(axis=0), 0)
        upper = np.maximum(uv.max(axis=0), 1)
        shader = material.node_tree.nodes.get("Principled BSDF")
        base = shader.inputs["Base Color"]
        image = color_image(base)
        if image:
            width, height = image.size
            pixels = np.empty(width * height * 4, dtype=np.float32)
            image.pixels.foreach_get(pixels)
            pixels = pixels.reshape(height, width, 4)
            # Sample padding from the same wrapping sampler as the source.
            sample = (np.arange(tile) - padding + 0.5) / usable
            u = (lower[0] + sample * (upper[0] - lower[0])) % 1
            v = (lower[1] + sample * (upper[1] - lower[1])) % 1
            xs = np.minimum((u * width).astype(int), width - 1)
            ys = np.minimum((v * height).astype(int), height - 1)
            colors = pixels[ys[:, None], xs[None, :]]
        else:
            colors = np.broadcast_to(tuple(base.default_value), (tile, tile, 4)).copy()
        # An opaque source may have unused alpha in its texture. Only its
        # glTF blend materials can contribute translucent pixels to the atlas.
        alpha = shader.inputs["Alpha"]
        if material.surface_render_method == "BLENDED":
            if not alpha.is_linked:
                colors[:, :, 3] = alpha.default_value
            if np.any(colors[:, :, 3] < 0.999):
                transparent.add(material)
        else:
            colors[:, :, 3] = 1
        x, y = (index % grid) * tile, (index // grid) * tile
        atlas[y:y + tile, x:x + tile] = colors
        for layer, loop in loops:
            u, v = (np.array(layer.data[loop].uv) - lower) / (upper - lower)
            layer.data[loop].uv = (
                (x + padding + usable * u) / 1024,
                (y + padding + usable * v) / 1024,
            )

    image = bpy.data.images.new("Street food atlas", width=1024, height=1024, alpha=True)
    image.pixels.foreach_set(atlas.ravel())
    image.pack()
    material = bpy.data.materials.new("Street food atlas")
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    texture = material.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    material.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    shader.inputs["Roughness"].default_value = 0.8
    # Share the atlas between opaque and blended faces. Keeping them in two
    # parts avoids making the entire cart transparent (and its depth sorting).
    blended = None
    if transparent:
        blended = material.copy()
        blended.name = "Street food atlas glass"
        blended.surface_render_method = "BLENDED"
        blended_shader = blended.node_tree.nodes.get("Principled BSDF")
        blended_texture = blended.node_tree.nodes.get(texture.name)
        blended.node_tree.links.new(
            blended_texture.outputs["Alpha"], blended_shader.inputs["Alpha"]
        )
    for obj in objects:
        slots = [
            int(obj.data.materials[face.material_index] in transparent)
            for face in obj.data.polygons
        ]
        obj.data.materials.clear()
        obj.data.materials.append(material)
        if blended:
            obj.data.materials.append(blended)
        for face, slot in zip(obj.data.polygons, slots, strict=True):
            face.material_index = slot

    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()


def export(objects, path):
    """Export the objects as a GLB and print its triangle count."""
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True)
    print(path.name, sum(triangles(obj) for obj in objects), "triangles", flush=True)


def build(name, filename, yaw, height, target):
    """Import one source GLB, clean it, normalize it and export the near-detail prop."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SOURCE / filename))
    # The NYC source includes real soda brands as separate meshes. The generic
    # food, condiments, menu boards and hot-dog umbrellas stay.
    if name == "ny-hotdog-cart":
        for obj in meshes():
            if obj.name.startswith(("soda-", "bottle-", "poland-sping")):
                bpy.data.objects.remove(obj, do_unlink=True)
    objects = meshes()
    normalize(objects, yaw, height)
    reduce(objects, target, 24)
    export(objects, OUTPUT / f"{name}.glb")
    if name in DIRECT_DISTANCE:
        build_direct_distance(name)
    else:
        build_distance(name, objects)


def build_distance(name, objects):
    """Export the distance (-lo) variant of a cart, reduced and atlased."""
    if name == "ny-hotdog-cart":
        # Keep the two thin umbrella poles as separate pieces through the
        # reduction. Simplifying the joined cart deletes these supports.
        reduce(objects, 1200, 20)
    atlas_material(objects)
    export(meshes(), OUTPUT / f"{name}-lo.glb")


def build_direct_distance(name):
    """Build a distance variant directly from its source file using the DIRECT_DISTANCE settings."""
    filename, yaw, height, target, minimum = DIRECT_DISTANCE[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SOURCE / filename))
    objects = meshes()
    normalize(objects, yaw, height)
    for obj in objects:
        if triangles(obj) < 20:
            continue
        bpy.context.view_layer.objects.active = obj
        planar = obj.modifiers.new("Preserve planar panels", "DECIMATE")
        planar.decimate_type = "DISSOLVE"
        planar.angle_limit = math.radians(5)
        planar.delimit = {"MATERIAL", "UV", "NORMAL"}
        bpy.ops.object.modifier_apply(modifier=planar.name)
    # The coffee cart's curved cloth is its most prominent feature. Reducing
    # it as aggressively as the small cups and bottles destroys its profile.
    reducible = [obj for obj in objects if not (
        name == "coffee-cart" and obj.name.startswith(("cloth-3", "ceiling"))
    )]
    reduce(reducible, target, minimum)
    atlas_material(objects)
    export(meshes(), OUTPUT / f"{name}-lo.glb")


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, config in (DIRECT_DISTANCE if "--direct-low" in sys.argv else MODELS).items():
        if "--only" in sys.argv and name != sys.argv[sys.argv.index("--only") + 1]:
            continue
        if "--direct-low" in sys.argv or ("--atlas-only" in sys.argv and name in DIRECT_DISTANCE):
            build_direct_distance(name)
            continue
        if "--atlas-only" in sys.argv:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.import_scene.gltf(filepath=str(OUTPUT / f"{name}.glb"))
            build_distance(name, meshes())
        else:
            build(name, *config)
