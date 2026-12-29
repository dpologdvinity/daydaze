"""Extract five distinct sushi plates from the owner's Sketchfab booth.

Pulls five plate groups out of the booth model, scales each to 0.26 m, lays them out on a small tray grid (x, y per
plate) and writes vendor-sushi-plates.glb into import_street_food.OUTPUT. Run through Blender like import_street_food.py,
then pack-sushi-plates.sh.
"""

from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from import_street_food import OUTPUT, SOURCE, export, meshes

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(SOURCE.parent / "stores/sushi__ramen_booth.glb"))
plates = []
for group, x, y in (
    ("Group001", -0.3, -0.15),
    ("Group002", 0, -0.15),
    ("Group003", 0.3, -0.15),
    ("Group008", -0.15, 0.15),
    ("Group007", 0.15, 0.15),
):
    objects = []
    for obj in meshes():
        parent = obj.parent
        while parent:
            if parent.name == group:
                objects.append(obj)
                break
            parent = parent.parent
    points = [obj.matrix_world @ vertex.co for obj in objects for vertex in obj.data.vertices]
    lower = Vector([min(p[i] for p in points) for i in range(3)])
    upper = Vector([max(p[i] for p in points) for i in range(3)])
    center = (lower + upper) / 2
    center.z = lower.z
    scale = 0.26 / max((upper - lower).x, (upper - lower).y)
    for obj in objects:
        transform = (
            Matrix.Translation(Vector((x, y, 0)))
            @ Matrix.Scale(scale, 4)
            @ Matrix.Translation(-center)
            @ obj.matrix_world
        )
        obj.parent = None
        obj.data = obj.data.copy()
        obj.data.transform(transform)
        obj.matrix_world = Matrix.Identity(4)
        plates.append(obj)

OUTPUT.mkdir(parents=True, exist_ok=True)
export(plates, OUTPUT / "vendor-sushi-plates.glb")
