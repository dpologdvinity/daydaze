"""Ground and scale individual food models from the archived Sketchfab collection.

    blender -b --factory-startup --python art/street/import_collection_food.py -- <collection dir> <out dir>

Each SOURCES row is (Sketchfab uid, output name, width in meters): the model is centered on x/y, stood on z = 0 and
scaled so its wider side is `width`, then written by import_street_food.export. Then run pack-collection-food.sh.
"""

from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from import_street_food import export, meshes

SOURCES = (
    ("765410b1bc2840009e285048516dc54b", "vendor-pepperoni-pizza", 0.39),
    ("0960a0f6eaf84515a240cba82256d283", "vendor-croissant-tray", 0.48),
)


def main():
    """Export full geometry for packing the two render tiers."""
    source, output = (Path(arg).resolve() for arg in sys.argv[sys.argv.index("--") + 1 :])
    output.mkdir(parents=True, exist_ok=True)
    for uid, name, width in SOURCES:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=str(source / uid / "scene.gltf"))
        objects = meshes()
        points = [obj.matrix_world @ vertex.co for obj in objects for vertex in obj.data.vertices]
        lower = Vector([min(p[i] for p in points) for i in range(3)])
        upper = Vector([max(p[i] for p in points) for i in range(3)])
        size = upper - lower
        center = (lower + upper) / 2
        center.z = lower.z
        scale = width / max(size.x, size.y)
        normalization = Matrix.Scale(scale, 4) @ Matrix.Translation(-center)
        for obj in objects:
            world = obj.matrix_world.copy()
            obj.parent = None
            obj.data = obj.data.copy()
            obj.data.transform(normalization @ world)
            obj.matrix_world = Matrix.Identity(4)
        print(name, "dimensions", tuple(size * scale), flush=True)
        export(objects, output / f"{name}.glb")


if __name__ == "__main__":
    main()
