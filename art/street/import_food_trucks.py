"""Build the normalized close and distance copies of two Sketchfab vendors (food truck and pani puri cart).

    blender -b --factory-startup --python art/street/import_food_trucks.py -- <out dir>

Reuses the helpers of import_street_food.py (source and output locations, normalize, reduce, export). Then run
pack-food-trucks.sh.
"""

from pathlib import Path
import sys
from zipfile import ZipFile

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from import_street_food import SOURCE, OUTPUT, export, meshes, normalize, reduce


def truck(low):
    """Build the food truck GLB; low selects the distance variant."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SOURCE / "food_truck.glb"))
    objects = meshes()
    normalize(objects, 90, 3.4)
    if low:
        # The van has layered body panels. Simplifying those layers independently
        # causes their surfaces to cross. Keep the large panels intact and reduce
        # the smaller detailed objects, then palette compatible source materials.
        bpy.context.view_layer.update()
        reduce([obj for obj in objects if max(obj.dimensions) < 1.3], 12000, 40)
    export(objects, OUTPUT / f"sketchfab-food-truck{'-lo' if low else ''}.glb")


def pani_puri(low):
    """Build the pani puri cart GLB from its zip; low selects the distance variant."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with ZipFile(SOURCE / "panipuri-cart-indian-appetizers.zip") as archive:
        for name in ("source/food vendor cart.fbx", "textures/food_cart2.png"):
            path = OUTPUT / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(archive.read(name))
    bpy.ops.import_scene.fbx(filepath=str(OUTPUT / "source/food vendor cart.fbx"))
    for image in bpy.data.images:
        if image.source == "FILE" and not image.packed_file:
            image.filepath = str(OUTPUT / "textures/food_cart2.png")
            image.reload()
            image.pack()
    objects = meshes()
    normalize(objects, 90, 2.25)
    for obj in objects:
        obj.data.validate(verbose=False, clean_customdata=False)
    reduce(objects, 10000 if low else 125000, 24)
    export(objects, OUTPUT / f"panipuri-cart{'-lo' if low else ''}.glb")


OUTPUT.mkdir(parents=True, exist_ok=True)
for is_low in (False, True):
    truck(is_low)
    pani_puri(is_low)
