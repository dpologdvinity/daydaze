"""Build decimated -lo.glb far twins for heavy street, park and garden furniture.

Reads the shipped near GLBs under public/models/ and writes <kind>-lo.glb
beside each one, preserving transforms, materials and UVs.

    blender --background --factory-startup --python-exit-code 1 --python art/street/build_lo.py
"""

import os

import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "models"))

# (subdir/kind, target triangles)
TARGETS = [
    ("street/fireescape", 250),
    ("street/fireescape-r", 250),
    ("street/bicycle", 200),
    ("street/trafficlight", 200),
    ("street/bikerack", 180),
    ("street/newsbox", 200),
    ("street/planter", 180),
    ("park/fountain", 220),
    ("garden/wisteria", 1200),
    ("garden/rose-arch", 350),
    ("garden/flower-box", 240),
    ("garden/hanging-planter", 240),
    ("garden/ivy-arch", 200),
    ("garden/hedge", 200),
]


def reset():
    """Empty the scene."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def meshes():
    """All mesh objects in the scene."""
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]


def tri_count(obj):
    """Triangle count of one object."""
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def decimate_scene(target):
    """Decimate all scene meshes so the total is about target triangles; returns the resulting total."""
    ms = meshes()
    total = sum(tri_count(o) for o in ms)
    if total <= target or total == 0:
        return total
    ratio = target / total
    for o in ms:
        n = tri_count(o)
        if n <= 4:
            continue
        mod = o.modifiers.new("decimate_lo", "DECIMATE")
        mod.ratio = max(ratio, 4 / n)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier="decimate_lo")
    return sum(tri_count(o) for o in ms)


def main():
    """Write a decimated <name>-lo.glb for every (path, target) entry in TARGETS."""
    for rel, target in TARGETS:
        src = os.path.join(ROOT, f"{rel}.glb")
        dst = os.path.join(ROOT, f"{rel}-lo.glb")
        reset()
        bpy.ops.import_scene.gltf(filepath=src)
        after = decimate_scene(target)
        bpy.ops.export_scene.gltf(
            filepath=dst,
            export_format="GLB",
            export_yup=True,
            export_apply=True,
            export_animations=False,
            export_cameras=False,
            export_lights=False,
        )
        print(f"BUILT {rel}-lo: {after} tris -> {dst}")


if __name__ == "__main__":
    main()
