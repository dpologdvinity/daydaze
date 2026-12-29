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
    """A cube resized to `size` (scale applied), optionally with a material."""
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
# --- rotate_z_deg, long_axis="any", exact length after every turn
import subprocess  # noqa: E402
from mathutils import Vector  # noqa: E402
from rig_fixture import make_rigged_tube, pose_bent  # noqa: E402

kitbash.clean_scene()
bar = box("bar", (4.0, 1.0, 1.0))  # long on X
kitbash.normalize([bar], rotate_z_deg=90)
size = kitbash.world_bbox([bar])[1] - kitbash.world_bbox([bar])[0]
assert abs(size.y - 4.0) < 1e-4 and abs(size.x - 1.0) < 1e-4, tuple(size)  # X became Y
for deg, ok in ((-90, True), (180, True), (270, True), (45, False), (30.5, False)):
    kitbash.clean_scene()
    b2 = box("b2", (2.0, 1.0, 1.0))
    try:
        kitbash.normalize([b2], rotate_z_deg=deg)
        assert ok, f"{deg} accepted"
    except ValueError as e:
        assert not ok and "multiple of 90" in str(e), (deg, e)
kitbash.clean_scene()
b3 = box("b3", (1.8, 1.5, 4.0))
kitbash.normalize([b3], long_axis="any", length_m=2.0)  # "any": no turn, but the length is still exact
size = kitbash.world_bbox([b3])[1] - kitbash.world_bbox([b3])[0]
assert abs(max(size) - 2.0) < 1e-4 and size.z == max(size), tuple(size)
kitbash.clean_scene()
b4 = box("b4", (4.0, 1.0, 1.0))
kitbash.normalize([b4], length_m=3.0, long_axis="Y", rotate_z_deg=90)  # turn X->Y, then 90 more: the length is measured after both
size = kitbash.world_bbox([b4])[1] - kitbash.world_bbox([b4])[0]
assert abs(max(size) - 3.0) < 1e-4, tuple(size)

# --- weld_by_distance: a cube whose every edge was split (importer style) welds back to 8 vertices
kitbash.clean_scene()
cube_s = box("split_cube", (1, 1, 1))
bm = bmesh.new()
bm.from_mesh(cube_s.data)
bmesh.ops.split_edges(bm, edges=bm.edges[:])
bm.to_mesh(cube_s.data)
bm.free()
assert len(cube_s.data.vertices) == 24
assert kitbash.weld_by_distance(cube_s) == 16 and len(cube_s.data.vertices) == 8 and len(cube_s.data.polygons) == 6

# --- add_glass_panes: (center, size, normal) and four-corner panes, one shared transmission material
kitbash.clean_scene()
wall = box("wall", (4, 0.2, 3))
gl = kitbash.add_glass_panes(wall, [((1.0, -0.2, 1.5), (0.8, 1.2), (0, -1, 0)),
                                    [(-1, -0.2, 1), (-0.2, -0.2, 1), (-0.2, -0.2, 2), (-1, -0.2, 2)]])
assert len(gl.data.polygons) == 2 and len(gl.data.materials) == 1 and gl.parent is wall
mat = gl.data.materials[0]
assert mat.node_tree.nodes["Principled BSDF"].inputs["Transmission Weight"].default_value == 1.0
p0 = gl.data.polygons[0]
assert abs(p0.area - 0.8 * 1.2) < 1e-4 and (Vector(p0.normal) - Vector((0, -1, 0))).length < 1e-4, (p0.area, tuple(p0.normal))
assert (gl.matrix_world @ Vector(p0.center) - Vector((1.0, -0.2, 1.5))).length < 1e-4  # world space, parenting moved nothing
p1 = gl.data.polygons[1]
assert abs(p1.area - 0.8) < 1e-4 and len(gl.data.uv_layers[0].data) == 8
for bad in ([], [((0, 0, 0), (0, 1), (0, 1, 0))], [((0, 0, 0),)]):
    try:
        kitbash.add_glass_panes(wall, bad)
        raise AssertionError(f"accepted {bad!r}")
    except ValueError:
        pass
# glass survives the optimizer's classification as its own transmission group
import optimize_model as _om  # noqa: E402
assert _om._material_class(mat) == "glass"

# --- armature-aware normalize: scale, turn and grounding go on the armature OBJECT; bones, weights and keys stay valid
kitbash.clean_scene()
arm, tube = make_rigged_tube(rings=12, around=8)
holder = bpy.data.objects.new("cm_root", None)  # a centimeter-scale parent, as in many imports
holder.scale = (100, 100, 100)
bpy.context.scene.collection.objects.link(holder)
arm.parent = holder
bpy.context.view_layer.update()
data_before = [tuple(v.co) for v in tube.data.vertices]
bones_before = [(b.name, tuple(b.head_local), tuple(b.tail_local)) for b in arm.data.bones]
keys_before = [(k.co[0], k.co[1]) for fc in arm.animation_data.action.layers[0].strips[0].channelbags[0].fcurves for k in fc.keyframe_points]
assert abs((kitbash.eval_bbox([tube])[1] - kitbash.eval_bbox([tube])[0]).z - 200.0) < 1e-2
objs = [holder, arm, tube]
info = kitbash.normalize(objs, target_height_m=1.0, rotate_z_deg=90)
assert arm in objs and tube in objs and info["armatures"] == [arm], objs
lo, hi = kitbash.eval_bbox([tube])
assert abs((hi - lo).z - 1.0) < 1e-3 and abs(lo.z) < 1e-3 and abs((lo.x + hi.x) / 2) < 1e-3, (tuple(lo), tuple(hi))
assert arm.parent is None and abs(arm.scale[0] - 0.5) < 1e-4, (arm.parent, tuple(arm.scale))
assert [tuple(v.co) for v in tube.data.vertices] == data_before, "mesh data was transformed: the skin would detach"
assert [(b.name, tuple(b.head_local), tuple(b.tail_local)) for b in arm.data.bones] == bones_before, "bone data was scaled"
assert [(k.co[0], k.co[1]) for fc in arm.animation_data.action.layers[0].strips[0].channelbags[0].fcurves for k in fc.keyframe_points] == keys_before
assert len(tube.vertex_groups) == 2 and len(tube.modifiers) == 1
rest_h = (kitbash.eval_bbox([tube])[1] - kitbash.eval_bbox([tube])[0])
pose_bent(arm, True)  # the weights still deform the mesh after normalize
bent = kitbash.eval_bbox([tube])[1] - kitbash.eval_bbox([tube])[0]
assert (bent - rest_h).length > 0.1, (tuple(rest_h), tuple(bent))

# --- import_asset drops the importer's bone-shape helper mesh (a custom_shape without vertex groups)
kitbash.clean_scene()
arm2, tube2 = make_rigged_tube(rings=8, around=6)
bpy.ops.mesh.primitive_ico_sphere_add(radius=0.1)
shape = bpy.context.active_object
shape.name = "Icosphere"
arm2.pose.bones["lower"].custom_shape = shape
blend = os.path.join(tempfile.mkdtemp(prefix="kitbash_rig_"), "rig.blend")
bpy.ops.wm.save_as_mainfile(filepath=blend)
kitbash.clean_scene(force=True)
got = kitbash.import_asset(blend)
assert sorted(o.type for o in got) == ["ARMATURE", "MESH"] and "Icosphere" not in [o.name for o in got], [(o.name, o.type) for o in got]
assert "Icosphere" not in bpy.data.objects

# --- double-sided geometry survives the weld; a merged pair keeps ONE vertex's weight
kitbash.clean_scene()
bm = bmesh.new()
vs = [bm.verts.new(c) for c in ((0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0))]
bm.faces.new(vs)
vs2 = [bm.verts.new(c) for c in ((0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0))]
bm.faces.new(vs2[::-1])  # the back side: same corners, opposite winding (leaf / fence)
me2 = bpy.data.meshes.new("two_sided")
bm.to_mesh(me2)
bm.free()
two = bpy.data.objects.new("two_sided", me2)
bpy.context.scene.collection.objects.link(two)
assert kitbash.weld_by_distance(two) == 0 and len(two.data.polygons) == 2 and len(two.data.vertices) == 8, (len(two.data.polygons), len(two.data.vertices))
wmesh = bpy.data.meshes.new("wdup")
wmesh.from_pydata([(0, 0, 0), (0, 0, 0), (1, 0, 0), (0, 1, 0), (0, -1, 0)], [], [(0, 2, 3), (1, 4, 2)])
wo = bpy.data.objects.new("wdup", wmesh)
bpy.context.scene.collection.objects.link(wo)
g = wo.vertex_groups.new(name="g")
g.add([0], 0.2, "REPLACE")
g.add([1], 0.8, "REPLACE")
assert kitbash.weld_by_distance(wo) == 1
wvals = [g.weight(v.index) for v in wo.data.vertices if any(ge.group == g.index for ge in v.groups)]
assert any(abs(w - 0.2) < 1e-4 or abs(w - 0.8) < 1e-4 for w in wvals), wvals  # one of the two, not an average

# --- add_glass_panes input validation
kitbash.clean_scene()
wall2 = box("wall2", (4, 0.2, 3))
nan = float("nan")
for bad in ([((0, 0, 0), (1, 1), (0, 0, 0))], [((0, 0, 0), (nan, 1), (0, -1, 0))], [((0, 0, 0), (1,), (0, -1, 0))], [((0, 0, 0), "ab", (0, -1, 0))],
            [((0, 0, 0), (1, float("inf")), (0, -1, 0))], [((nan, 0, 0), (1, 1), (0, -1, 0))],
            [[(0, 0, 0), (1, 0, 0), (1, nan, 0), (0, 1, 0)]], [((0, 0, 0), (1, 1), (0, -1, 0))] * (kitbash.MAX_PANES + 1)):
    try:
        kitbash.add_glass_panes(wall2, bad)
        raise AssertionError(f"accepted {str(bad)[:60]}")
    except ValueError:
        pass
assert len(kitbash.add_glass_panes(wall2, [((0, 0, 0), (1, 1), (0, -1, 0))] * kitbash.MAX_PANES).data.polygons) == kitbash.MAX_PANES

# --- normalize: an Armature modifier without an object is static, not a crash; a rig saved in a bent pose is scaled from its REST pose
kitbash.clean_scene()
lonely = box("lonely", (1, 1, 2))
lonely.modifiers.new("Armature", "ARMATURE")  # object left empty
kitbash.normalize([lonely], target_height_m=1.0)
assert abs((kitbash.world_bbox([lonely])[1] - kitbash.world_bbox([lonely])[0]).z - 1.0) < 1e-4
kitbash.clean_scene()
arm3, tube3 = make_rigged_tube(rings=12, around=8)
pose_bent(arm3, True)
kitbash.normalize([arm3, tube3], target_height_m=1.0)
assert arm3.data.pose_position == "POSE", "normalize must restore the pose position"
arm3.data.pose_position = "REST"
bpy.context.view_layer.update()
rest_box = kitbash.eval_bbox([tube3])
assert abs((rest_box[1] - rest_box[0]).z - 1.0) < 1e-3 and abs(rest_box[0].z) < 1e-3, (tuple(rest_box[0]), tuple(rest_box[1]))

# --- set_image_pixels: colorspace first, pixels survive (colorspace AFTER pixels zeroed them); 5e-3: packed sRGB is 8-bit
for cs in ("sRGB", "Non-Color"):
    im = bpy.data.images.new(f"px_{cs}", 8, 4, alpha=True)
    want = np.random.default_rng(3).random((4, 8, 4)).astype(np.float32)
    kitbash.set_image_pixels(im, want, cs)
    got = np.empty(8 * 4 * 4, dtype=np.float32)
    im.pixels.foreach_get(got)
    assert im.colorspace_settings.name == cs and im.packed_file is not None
    assert float(np.abs(got.reshape(4, 8, 4) - want).max()) < 5e-3, (cs, float(np.abs(got.reshape(4, 8, 4) - want).max()))
try:
    kitbash.set_image_pixels(im, np.zeros((3, 3, 4)))
    raise AssertionError("size mismatch accepted")
except ValueError:
    pass

# --- the CLI end to end (it used to crash with 'Object of type Object is not JSON serializable')
kitbash.clean_scene()
sofa = box("sofa", (2.0, 0.8, 0.9), tex_mat("sofa_mat", (0.2, 0.4, 0.8, 1)))
cli_dir = tempfile.mkdtemp(prefix="kitbash_cli_")
src_glb = os.path.join(cli_dir, "in.glb")
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=src_glb, export_format="GLB", use_selection=True)
out_glb = os.path.join(cli_dir, "out.glb")
cp = subprocess.run(["blender", "--background", "--factory-startup", "--python-exit-code", "1", "--python", os.path.join(HERE, "kitbash.py"),
                     "--", "--in", src_glb, "--length", "3", "--long-axis", "Y", "--rotate-z", "90", "--glb", out_glb],
                    capture_output=True, text=True, timeout=600, check=False)
line = next((ln for ln in cp.stdout.splitlines() if ln.startswith("KITBASH_REPORT ")), None)
assert cp.returncode == 0 and line, (cp.returncode, cp.stdout[-800:], cp.stderr[-800:])
rep = json.loads(line.split(" ", 1)[1])
assert abs(max(rep["bbox_m"]) - 3.0) < 1e-3 and rep["issues"]["materials_merged"] == 0 and "objects" not in rep["issues"], rep
assert os.path.getsize(out_glb) > 100

print("KITBASH SELFTEST OK")
