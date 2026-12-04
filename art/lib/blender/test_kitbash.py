"""Blender self-test for kitbash normalize/clean_scene/clearcoat/split. Run:

  nice -n 19 timeout 600 blender --background --factory-startup --python-exit-code 1 \
      --python art/lib/blender/test_kitbash.py

Not run by CI (needs Blender); run it with the command above.
"""

from __future__ import annotations

import json
import os
import struct
import sys
import tempfile

import bmesh
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import kitbash  # noqa: E402


def box(name: str, size: tuple[float, float, float], mat: bpy.types.Material | None = None) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add()
    ob = bpy.context.active_object
    ob.name = name
    ob.dimensions = size
    bpy.ops.object.transform_apply(scale=True)
    if mat:
        ob.data.materials.append(mat)
    return ob


def tex_mat(name: str, color: tuple[float, float, float, float], size: int = 4) -> bpy.types.Material:
    """Material whose base color is an image filled with ``color``."""
    img = bpy.data.images.new(f"{name}_img", size, size, alpha=True)
    img.pixels.foreach_set(list(color) * (size * size))
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree.nodes.new("ShaderNodeTexImage")
    t.image = img
    m.node_tree.links.new(t.outputs["Color"], m.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
    return m


# clean_scene: removes the default Cube of --factory-startup, and anything else
bpy.ops.mesh.primitive_cube_add()
kitbash.clean_scene()
assert len(bpy.data.objects) == 0, [o.name for o in bpy.data.objects]

# materials: .001 / .002 with different textures stay distinct; a true duplicate merges
a = tex_mat("Material", (1, 0, 0, 1))
b = tex_mat("Material.001", (0, 1, 0, 1))
c = tex_mat("Material.002", (0, 0, 1, 1))
dup = a.copy()
dup.name = "Material.003"  # same textures as `a`
o1, o2, o3, o4 = (box(f"b{i}", (1, 1, 1), m) for i, m in enumerate((a, b, c, dup)))
empty = bpy.data.objects.new("root", None)
bpy.context.scene.collection.objects.link(empty)
objs = [empty, o1, o2, o3, o4]
info = kitbash.normalize(objs)
used = sorted({o.material_slots[0].material.name for o in (o1, o2, o3, o4)})
assert used == ["Material", "Material.001", "Material.002"], used
assert info["materials_merged"] == 1, info
# live objects only: no freed empty left in the caller's list or in the result
assert empty not in objs and len(objs) == 4, objs
assert all(o.name in bpy.data.objects for o in objs), "dangling object returned"
assert [o.name for o in info["objects"]] == [o.name for o in objs]

# length_m and long_axis: a 4 m (X) x 1.8 x 1.5 car-like box asked to be 4.5 m long on Y
kitbash.clean_scene()
car = box("car", (4.0, 1.8, 1.5))
kitbash.normalize([car], length_m=4.5, long_axis="Y")
lo, hi = kitbash.world_bbox([car])
size = hi - lo
assert abs(size.y - 4.5) < 1e-3 and size.x < size.y and size.z < size.y, tuple(size)
assert abs(size.x - 1.8 * 4.5 / 4.0) < 1e-3 and abs(lo.z) < 1e-4  # grounded, uniformly scaled
kitbash.clean_scene()
car = box("car", (1.8, 1.5, 4.0))  # long on Z: asked for Y
kitbash.normalize([car], long_axis="Y")
size = kitbash.world_bbox([car])[1] - kitbash.world_bbox([car])[0]
assert size.y == max(size), tuple(size)
try:
    kitbash.normalize([car], target_height_m=1, length_m=2)
    raise AssertionError("two sizes accepted")
except ValueError:
    pass

# clearcoat: exported as KHR_materials_clearcoat
kitbash.clean_scene()
paint = tex_mat("paint", (0.6, 0.1, 0.1, 1))
shell = box("shell", (2, 1, 1), paint)
kitbash.set_clearcoat(paint, 1.0, 0.05)
glb = os.path.join(tempfile.mkdtemp(prefix="kitbash_test_"), "cc.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB")
with open(glb, "rb") as f:
    f.seek(12)
    n, _ = struct.unpack("<II", f.read(8))
    gj = json.loads(f.read(n))
ext = gj["materials"][0]["extensions"]["KHR_materials_clearcoat"]
assert ext["clearcoatFactor"] == 1.0 and abs(ext["clearcoatRoughnessFactor"] - 0.05) < 1e-6, ext
assert "KHR_materials_clearcoat" in gj["extensionsUsed"]

# split_material_by_faces: dark gray faces (glass) get their own material
kitbash.clean_scene()
img = bpy.data.images.new("atlas", 8, 8, alpha=True)
px = np.tile(np.array([0.8, 0.1, 0.1, 1.0], dtype=np.float32), (8, 8, 1))  # red paint
px[:, 4:] = (0.03, 0.03, 0.04, 1.0)  # right half: dark, gray (glass)
img.pixels.foreach_set(px.ravel())
m = bpy.data.materials.new("car")
m.use_nodes = True
t = m.node_tree.nodes.new("ShaderNodeTexImage")
t.image = img
m.node_tree.links.new(t.outputs["Color"], m.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
bpy.ops.mesh.primitive_plane_add()
quad = bpy.context.active_object
quad.data.materials.append(m)
me = quad.data
me.uv_layers.new(name="UV")
# subdivide into 4 quads; left half samples the red paint, right half the dark gray
bm = bmesh.new()
bm.from_mesh(me)
bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=1, use_grid_fill=True)
bm.faces.ensure_lookup_table()
uvlay = bm.loops.layers.uv.verify()
for f in bm.faces:
    left = f.calc_center_median().x < 0
    for loop in f.loops:
        loop[uvlay].uv = (0.1 + 0.2 * (loop.vert.co.x < 0), 0.5) if left else (0.9, 0.5)
bm.to_mesh(me)
bm.free()
mask = kitbash.dark_face_mask(quad)
assert 0 < mask.sum() < len(mask), mask
glass = bpy.data.materials.new("glass")
n = kitbash.split_material_by_faces(quad, mask, glass)
assert n == int(mask.sum()) and len(quad.material_slots) == 2
idx = np.array([p.material_index for p in quad.data.polygons])
assert (idx[mask] == 1).all() and (idx[~mask] == 0).all()
assert kitbash.split_material_by_faces(quad, lambda p: p.index == 0, glass) == 1  # callable, no duplicate slot
assert len(quad.material_slots) == 2
try:
    kitbash.split_material_by_faces(quad, [True], glass)
    raise AssertionError("short mask accepted")
except ValueError:
    pass
# dark_face_mask refuses a huge base color image; split_material_by_faces refuses Edit mode
big = bpy.data.images.new("big", 4100, 2, alpha=True)
bm_ = bpy.data.materials.new("bigmat")
bm_.use_nodes = True
bt = bm_.node_tree.nodes.new("ShaderNodeTexImage")
bt.image = big
bm_.node_tree.links.new(bt.outputs["Color"], bm_.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
quad.data.materials.clear()
quad.data.materials.append(bm_)
try:
    kitbash.dark_face_mask(quad)
    raise AssertionError("4100 px image accepted")
except ValueError as e:
    assert "4096" in str(e)
bpy.context.view_layer.objects.active = quad
bpy.ops.object.mode_set(mode="EDIT")
try:
    kitbash.split_material_by_faces(quad, lambda p: True, glass)
    raise AssertionError("edit mode accepted")
except ValueError as e:
    assert "Object mode" in str(e)
finally:
    bpy.ops.object.mode_set(mode="OBJECT")

# clean_scene refuses to discard unsaved changes in a saved file unless forced
saved = os.path.join(tempfile.mkdtemp(prefix="kitbash_test_"), "scene.blend")
bpy.ops.wm.save_as_mainfile(filepath=saved)
bpy.ops.mesh.primitive_cube_add()  
bpy.context.active_object.name = "unsaved_edit"
bpy.ops.ed.undo_push(message="edit")  # background mode only flags the file dirty after an undo push
assert bpy.data.is_dirty
try:
    kitbash.clean_scene()
    raise AssertionError("dirty file discarded")
except ValueError as e:
    assert "force" in str(e)
assert "unsaved_edit" in bpy.data.objects
kitbash.clean_scene(force=True)
assert len(bpy.data.objects) == 0
print("KITBASH SELFTEST OK")
