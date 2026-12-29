"""Build game-ready hobby props from the archived Sketchfab glTF sources.

Run Blender with the prop key, extracted scene.gltf, and output directory
after --. Export all three detail levels, retaining all source faces at high.
Compress each resulting GLB with glTF Transform optimize --compress meshopt
--texture-compress webp --simplify false --instance false --flatten false
--palette false --prune-attributes false. The original source ZIPs and licenses
are in the original-assets branch under sketchfab/<uid>. For token, reel, postcard and collectible variants, use --flatten true
--join true to batch their shared material. Garden, festival and travel
stamps use the archived Roll of Stamps source with custom printed artwork.
"""

import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
from kitbash import clean_scene, import_asset, normalize, render_preview, report, weld_by_distance, world_bbox

# prop key -> longest dimension in meters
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
    "moon-pin": 0.15,
    "bicycle-pin": 0.15,
    "star-charm": 0.16,
    "bell-charm": 0.16,
    "silver-token": 0.16,
    "copper-token": 0.16,
    "leaf-fossil": 0.22,
    "shell-fossil": 0.22,
    "pearl-button": 0.14,
    "flower-button": 0.14,
    "street-lamp": 0.20,
    "city-postcard": 0.24,
    "friend-postcard": 0.24,
    "travel-stamp": 0.18,
    "garden-stamp": 0.18,
    "festival-stamp": 0.18,
}

def themed_stamp_print(theme):
    """Repaint the stamp roll's texture with six themed designs, keeping the source UVs."""
    # Retain the downloaded roll and its UVs, replacing the six printed designs.
    image = next(img for img in bpy.data.images if img.name.endswith("baseColor.png"))
    width, height = image.size
    pixels = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(height, width, 4)
    tile_w = round(width * 0.1)
    tile_h = round(height * 0.3)
    y, x = np.mgrid[:tile_h, :tile_w]
    x = x / tile_w - 0.5
    y = y / tile_h - 0.5
    radius = np.hypot(x, y)
    theta = np.arctan2(y, x)
    edge = (abs(x) < 0.46) & (abs(y) < 0.46)
    inner = (abs(x) < 0.39) & (abs(y) < 0.39)
    if theme == "garden-stamp":
        background = (0.12, 0.42, 0.24)
        border = (0.92, 0.81, 0.53)
        petals = radius < 0.19 + 0.09 * np.cos(theta * 6)
        center = radius < 0.075
    elif theme == "festival-stamp":
        background = (0.18, 0.13, 0.40)
        border = (0.97, 0.64, 0.27)
        petals = (radius < 0.33) & (radius > 0.07) & (np.cos(theta * 12) > 0.82)
        center = radius < 0.07
    else:
        background = (0.12, 0.29, 0.58)
        border = (0.82, 0.88, 0.94)
        petals = (radius < 0.30) & ((abs(np.sin(x * 22)) < 0.15) | (abs(np.sin(y * 16)) < 0.15))
        center = radius < 0.045
    for tile in range(6):
        patch = pixels[:tile_h, tile * tile_w : (tile + 1) * tile_w, :3]
        patch[:] = (0.95, 0.93, 0.86)
        patch[edge] = border
        patch[inner] = background
        patch[petals] = (0.94, 0.54, 0.31)
        patch[center] = (1.0, 0.87, 0.42)
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()


def themed_postcard_print():
    """Print a stylized sunset on the postcard's face in the source texture atlas."""
    # The grounded source card exposes the left half of its UV atlas.
    # Print a stylized sunset on that face, with neutral paper on the other.
    image = next(img for img in bpy.data.images if img.name.endswith("baseColor.jpeg"))
    width, height = image.size
    pixels = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(height, width, 4)
    patch = pixels[:, : width // 2, :3]
    pixels[:, width // 2 :, :3] = (0.94, 0.91, 0.84)
    y, x = np.mgrid[:height, : width // 2]
    # The source front is sideways in its UV atlas.
    u = (y / height - 0.30) / 0.70
    v = x / (width // 2)
    sky = np.clip(v, 0, 1)
    patch[:, :, 0] = 0.38 + 0.54 * sky
    patch[:, :, 1] = 0.19 + 0.40 * sky
    patch[:, :, 2] = 0.45 - 0.25 * sky
    sun = ((u - 0.56) * 1.4) ** 2 + (v - 0.62) ** 2 < 0.15 ** 2
    patch[sun] = (1.0, 0.85, 0.40)
    hills = v > 0.76 + 0.045 * np.sin(u * 15) + 0.02 * np.cos(u * 29)
    patch[hills] = (0.19, 0.15, 0.28)
    water = v > 0.88
    patch[water] = (0.22, 0.28, 0.40)
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()


key, source, output = sys.argv[sys.argv.index("--") + 1 :]
output = Path(output)
output.mkdir(parents=True, exist_ok=True)
clean_scene()
objects = import_asset(source)
normalize(objects, length_m=LENGTHS[key])
if key in ("garden-stamp", "festival-stamp", "travel-stamp"):
    themed_stamp_print(key)
if key == "friend-postcard":
    themed_postcard_print()
if key in (
    "bicycle-pin",
    "moon-pin",
    "silver-token",
    "copper-token",
    "flower-button",
    "pearl-button",
    "city-postcard",
    "friend-postcard",
):
    # Rest thin collectibles on their broad face, so the design is visible from above.
    lo, hi = world_bbox(objects)
    size = hi - lo
    thin = min(range(3), key=lambda axis: size[axis])
    if thin != 2:
        rotation = Matrix.Rotation(-math.pi / 2, 4, "Y" if thin == 0 else "X")
        for obj in objects:
            if obj.type == "MESH":
                obj.data.transform(rotation)
        normalize(objects, length_m=LENGTHS[key])
if key in ("copper-token", "bell-charm", "star-charm"):
    # Give the untextured source objects their familiar metallic finish.
    color = (0.52, 0.24, 0.09, 1.0) if key == "copper-token" else (0.78, 0.53, 0.16, 1.0)
    for material in bpy.data.materials:
        if material.use_nodes:
            for node in material.node_tree.nodes:
                if node.type == "BSDF_PRINCIPLED":
                    node.inputs["Base Color"].default_value = color
                    node.inputs["Metallic"].default_value = 0.65
                    node.inputs["Roughness"].default_value = 0.35
if key == "cutting-board":
    # The downloaded board stands on end; lay the decorated face upward.
    for obj in objects:
        if obj.type == "MESH":
            obj.data.transform(Matrix.Rotation(-math.pi / 2, 4, "Y"))
    normalize(objects, length_m=LENGTHS[key])
meshes = [obj for obj in bpy.data.objects if obj.type == "MESH"]
reports = {}
# triangle limit of the low detail: tokens and the street lamp need more to stay readable
low_target = {"token": 4000, "street-lamp": 1800}.get(key, 900)
# (detail, triangle limit or None for full source geometry, longest texture side in px)
for detail, max_triangles, max_texture in (
    ("high", None, 2048),
    ("medium", 4000, 1024),
    ("low", low_target, 512),
):
    triangles = report(meshes)["triangles"]
    if max_triangles is not None and triangles > max_triangles:
        if detail == "medium" and key in ("bicycle-pin", "star-charm", "street-lamp"):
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
