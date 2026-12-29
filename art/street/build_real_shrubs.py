"""Real scanned shrubs, planter and hydrant for the city (Poly Haven, CC0).

Composes three furniture models from Poly Haven scans (see docs/assets.md):
  garden/hedge    a row of three anthurium_botany_01 bushes (the hedge spots are 2 m apart),
  street/planter  planter_box_01 with two anthurium_botany_01 bushes growing out of it,
  street/hydrant  fire_hydrant (the new, painted one; chain left off), 0.75 m tall.
Each stands on y = 0, centered on x and z, facing +z, in meters. The raw output
is heavy (tens of thousands of triangles); simplify and compress it afterwards:

    SRC_PH=<dir of Poly Haven gltf folders> OUT=<dir> \\
      blender --background --factory-startup --python-exit-code 1 \\
      --python art/street/build_real_shrubs.py
    G="npx -y @gltf-transform/cli@4.5.1"; C="--compress meshopt --texture-compress webp"
    $G optimize $OUT/hedge.glb public/models/garden/hedge.glb $C --texture-size 1024 --simplify-ratio 0.075 --simplify-error 0.1
    $G optimize $OUT/planter.glb public/models/street/planter.glb $C --texture-size 1024 --simplify false
    $G optimize $OUT/hydrant.glb public/models/street/hydrant.glb $C --texture-size 1024 --simplify-ratio 0.052 --simplify-error 0.05
    # far twins (-lo) are the near file simplified again at 512 px: hedge ratio 0.15, planter 0.18, hydrant 0.43 (all --simplify-error 1)
"""

import os

import bpy

SRC_PH = os.environ["SRC_PH"]
OUT = os.environ["OUT"]
os.makedirs(OUT, exist_ok=True)


def meshes():
    """All mesh objects in the scene."""
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]


def load(name, keep=None):
    """Imports one Poly Haven scan, flattens it to world-space meshes, returns those in `keep` (or all)."""
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=f"{SRC_PH}/{name}/{name}.gltf")
    new = [o for o in bpy.context.scene.objects if o not in before]
    bpy.ops.object.select_all(action="DESELECT")
    for o in new:
        o.select_set(True)
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    out = [o for o in new if o.type == "MESH" and (not keep or o.name in keep)]
    for o in new:
        if o not in out:
            bpy.data.objects.remove(o)
    for o in out:
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return out


def span(o):
    """(min x, min y, max x, max y) of the mesh in world space."""
    xs = [v.co.x for v in o.data.vertices]
    ys = [v.co.y for v in o.data.vertices]
    return min(xs), min(ys), max(xs), max(ys)


def put(o, s, x, y, z=0.0, turn=0.0):
    """Scales `o` by s about its own footprint center, then stands that center at (x, y), ground at z."""
    x0, y0, x1, y1 = span(o)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    o.rotation_euler[2] = turn
    o.scale = (s, s, s)
    bpy.context.view_layer.update()
    o.location = (x - s * cx, y - s * cy, z)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def copy_of(o):
    """Duplicate an object with its own mesh data and link it into the scene."""
    c = o.copy()
    c.data = o.data.copy()
    bpy.context.scene.collection.objects.link(c)
    return c


def finish(name):
    """Join the scene's meshes and export them as <name>.glb."""
    ms = meshes()
    bpy.ops.object.select_all(action="DESELECT")
    for o in ms:
        o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    bpy.ops.object.join()
    bpy.ops.export_scene.gltf(
        filepath=f"{OUT}/{name}.glb", export_format="GLB", export_yup=True,
        export_apply=True, export_animations=False, export_cameras=False, export_lights=False,
    )
    print("BUILT", name, sum(len(p.vertices) - 2 for o in meshes() for p in o.data.polygons))


def reset():
    """Empty the scene."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


# Hedge: three different plants in a row, ~0.75 m tall (the scans stand 0.35-0.5 m, so ~1.5x).
reset()
bushes = {o.name: o for o in load("anthurium_botany_01", keep=("anthurium_botany_01_a", "anthurium_botany_01_b", "anthurium_botany_01_c"))}
for key, x, y, s, turn in (("anthurium_botany_01_a", -0.8, 0.0, 1.5, 0.0), ("anthurium_botany_01_b", 0.1, 0.05, 1.55, 1.0), ("anthurium_botany_01_c", 0.95, 0.0, 1.5, 2.0)):
    put(bushes[key], s, x, y, turn=turn)
finish("hedge")

# Planter: a 1.2 m box, two bushes out of its soil.
reset()
box = load("planter_box_01")[0]
bushes = {o.name: o for o in load("anthurium_botany_01", keep=("anthurium_botany_01_a", "anthurium_botany_01_c"))}
# The box is flat planks and the leaves smooth sheets, so both survive Blender's
# decimate; the planter is then compressed without gltf-transform's simplify (one
# ratio for every part would flatten the box).
def cut(o, tris):
    """Decimate an object to about tris triangles and apply the modifier."""
    d = o.modifiers.new("d", "DECIMATE")
    d.ratio = tris / sum(len(p.vertices) - 2 for p in o.data.polygons)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier="d")


cut(box, 500)
for o in bushes.values():
    cut(o, 700)
put(box, 1.3, 0.0, 0.0)
top = 0.42 * 1.3 * 0.85
put(bushes["anthurium_botany_01_a"], 0.85, -0.3, 0.0, z=top, turn=0.5)
put(bushes["anthurium_botany_01_c"], 1.0, 0.32, 0.0, z=top, turn=2.5)
finish("planter")

# Hydrant: the painted one with its caps, no chain, 0.75 m tall (real height).
reset()
load("fire_hydrant", keep=("fire_hydrant", "fire_hydrant_cap_01", "fire_hydrant_cap_02", "fire_hydrant_cap_03"))
ms = meshes()
x0 = min(span(o)[0] for o in ms); x1 = max(span(o)[2] for o in ms)
y0 = min(span(o)[1] for o in ms); y1 = max(span(o)[3] for o in ms)
for o in ms:
    o.scale = (0.75 / 0.8,) * 3
    o.location = (-(x0 + x1) / 2 * 0.9375, -(y0 + y1) / 2 * 0.9375, 0)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
finish("hydrant")
