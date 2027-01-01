"""Builds the facade detail bays from Quaternius' Downtown City MegaKit (CC0).

    KIT="/path/to/Exports/glTF (Godot)" \
      blender --background --factory-startup --python art/city/facade_bays.py \
      -- /tmp/facade.glb

The dream city's flat-faced bodies (palazzo, theater, heritage, storybook,
terrace) carry few authored windows, so wide stretches of their street face
are blank. A bay is one hung piece for that wall: a window frame, a shop
front, a door or a cornice, taken from the kit's modules. Each bay is 4 m wide (a
cornice, 4 m too) and, for windows and shops, one storey (3.4 m) tall; its
back plane is the wall (z = 0 in glTF), and it stands out of it by at most
about 0.5 m. The kit's brick wall slabs, interior walls and dirt are dropped
(the dream body is the wall), and each piece is pushed out so its glass sits
just proud of the wall instead of recessed into it.

The kit's textures are not used. Faces are two parts, so the client
(placements: src/game/city/buildings/facade.ts) can paint them:
  frame  vertex color is a grey level; the client multiplies the instance's
         tint (the district's trim color), so dark metal stays dark.
  glass  the client gives it sky tone by day and warm light at night.
Run `scripts/imports/import-facade.sh` to optimize the output into
public/models/city-dream/facade.glb. docs/assets.md records the kit.
"""

import math
import os
import sys

import bmesh
import bpy

KIT = os.environ.get("KIT", "/tmp/daydaze-city/kit/Exports/glTF (Godot)")
OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/facade.glb"
PREVIEW = os.environ.get("PREVIEW")  # path of a PNG to render the lineup to

# One storey in meters in the dream city (the kit's storey is KIT_STOREY, so window and shop prefabs are stretched).
STOREY = 3.4
# One storey in the Downtown City MegaKit, in meters.
KIT_STOREY = 3.0
CORNICE_TOP = 1.0  # facade.ts CORNICE_HEIGHT: a cornice's top is flush with the wall's

# kit material -> grey level of the frame, "glass", or None to drop the faces
FRAME = {
    "MI_Trim": 1.0,
    "MI_Trim_Dark": 0.14,
    "MI_Trim_Green": 0.6,
    "MI_Trim_MetalConcrete": 0.3,
    "MI_Concrete": 0.72,
    "MI_Ornaments": 0.9,
    "MI_RedBrick": None,
    "MI_RedBrick_Pale": None,
    "MI_InteriorWall": None,
    "MI_InteriorFloor": None,
    "MI_Dirt": None,
    "MI_Glass": "glass",
    "MI_FakeInterior": None,
}

# Prefabs: name -> (modules, collapse ratio). A module is
# (kit name, x along the wall, z up, mirror, keep) where `keep` lists kit
# materials that stay although FRAME drops them (a shutter is its wall slab; a
# column is its brick). `tall` prefabs are stretched to one storey.
WALL = ("MI_InteriorWall",)
BRICK = ("MI_RedBrick", "MI_RedBrick_Pale")
PREFABS = {
    # ---- windows: one upper storey each
    "w-inset": ([("Brick_Inset_Window", 0, 0, False, ())], 0.35),
    "w-double": ([("Brick_RedWhite_DoubleWindow", 0, 0, False, ())], 0.2),
    "w-curved": ([("Brick_Window_CurvedDouble", 0, 0, False, ())], 0.12),
    "w-metal": ([("Metal_Window", 0, 0, False, ())], 0.3),
    "w-pair": (
        [("Brick_Window_Square_Single", -1, 0, False, ()), ("Brick_Window_Square_Single", 1, 0, False, ())],
        0.5,
    ),
    "w-pair-trim": (
        [("Brick_Window_Trim_Single", -1, 0, False, ()), ("Brick_Window_Trim_Single", 1, 0, False, ())],
        0.25,
    ),
    "w-arch-small": ([("Brick_Inset_Window_Curved_Small", 0, 0, False, ())], 0.25),
    "w-arch": ([("Brick_Inset_Window_Curved", 0, 0, False, ())], 0.25),
    # ---- shop fronts and doors: the ground storey
    "s-display": (
        [("Metal_FirstFloor_Window", -1, 0, False, ()), ("Metal_FirstFloor_Window", 1, 0, False, ())],
        0.6,
    ),
    "s-green": (
        [
            ("Trim_FirstFloor_Window_001", -1, 0, False, ()),
            ("Trim_FirstFloor_Window_001", 1, 0, False, ()),
            ("Trim_FirstFloor_Window_Columns", -1, 0, False, ()),
            ("Trim_FirstFloor_Window_Columns", 1, 0, False, ()),
        ],
        0.5,
    ),
    "s-shutter": (
        [("Metal_FirstFloor_Wall", -1, 0, False, WALL), ("Metal_FirstFloor_Wall", 1, 0, False, WALL)],
        1.0,
    ),
    "s-door-l": (
        [("DoorFrame_Trim", -1, 0, False, ()), ("Trim_FirstFloor_Window_001", 1, 0, False, ())],
        0.25,
    ),
    "s-door-r": (
        [("DoorFrame_Trim", 1, 0, False, ()), ("Trim_FirstFloor_Window_001", -1, 0, False, ())],
        0.25,
    ),
    "s-full": ([("Metal_FullWindow", -1, 0, False, ()), ("Metal_FullWindow", 1, 0, False, ())], 0.5),
    "s-mixed": (
        [("Metal_FirstFloor_Window", -1, 0, False, ()), ("Metal_FullWindow", 1, 0, False, ())],
        0.5,
    ),
    "s-wooden": (
        [
            ("DoorFrame_Wooden", 0, 0, False, ()),
            ("Brick_Column_Small", -1.75, 0, False, BRICK),
            ("Brick_Column_Small", 1.75, 0, False, BRICK),
        ],
        0.3,
    ),
    # ---- doors: 2 m wide and 3 m tall, set in the bodies' entry arches
    "d-trim": ([("DoorFrame_Trim", 0, 0, False, ())], 0.25),
    "d-wooden": ([("DoorFrame_Wooden", 0, 0, False, ())], 0.3),
    "d-metal": ([("DoorFrame_Metal_Single", 0, 0, False, ())], 0.5),
    "d-metal-1": (
        [("DoorFrame_Metal_Single", 0, 0, False, ()), ("Door_1", 0, 0, False, ()), ("Door_1", 0, 0, True, ())],
        0.35,
    ),
    "d-metal-2": (
        [("DoorFrame_Metal_Single", 0, 0, False, ()), ("Door_2", 0, 0, False, ()), ("Door_2", 0, 0, True, ())],
        0.5,
    ),
    "d-metal-3": (
        [("DoorFrame_Metal_Single", 0, 0, False, ()), ("Door_3", 0, 0, False, ()), ("Door_3", 0, 0, True, ())],
        0.5,
    ),
    "d-trim-2": (
        [("DoorFrame_Trim", 0, 0, False, ()), ("Door_2", 0, 0, False, ()), ("Door_2", 0, 0, True, ())],
        0.25,
    ),
    "d-wooden-3": (
        [("DoorFrame_Wooden", 0, 0, False, ()), ("Door_3", 0, 0, False, ()), ("Door_3", 0, 0, True, ())],
        0.3,
    ),
    # ---- cornices: hung under the wall's cap
    "c-trim": ([("Cornice_Trim_Center", -1, 0, False, ()), ("Cornice_Trim_Center", 1, 0, False, ())], 0.25),
    "c-metal": ([("Cornice_Metal_Center", -1, 0, False, ()), ("Cornice_Metal_Center", 1, 0, False, ())], 0.5),
    "c-brick": (
        [("Cornice_Brick_Center", -1, 0, False, BRICK), ("Cornice_Brick_Center", 1, 0, False, BRICK)],
        1.0,
    ),
    "c-trim-guard": (
        [
            ("Cornice_Trim_Center", -1, 0.62, False, ()),
            ("Cornice_Trim_Center", 1, 0.62, False, ()),
            ("Trim_Wall_Guard", -1, 0, False, ()),
            ("Trim_Wall_Guard", 1, 0, False, ()),
        ],
        0.3,
    ),
    "c-trim-frieze": (
        [
            ("Cornice_Trim_Center", -1, 0.15, False, ()),
            ("Cornice_Trim_Center", 1, 0.15, False, ()),
            ("Brick_Ornament_Horizontal", -1, -0.35, False, BRICK),
            ("Brick_Ornament_Horizontal", 1, -0.35, False, BRICK),
        ],
        0.12,
    ),
    "c-metal-guard": (
        [
            ("Cornice_Metal_Center", -1, 0.62, False, ()),
            ("Cornice_Metal_Center", 1, 0.62, False, ()),
            ("Trim_Wall_Guard", -1, 0, False, ()),
            ("Trim_Wall_Guard", 1, 0, False, ()),
        ],
        0.5,
    ),
    "c-brick-guard": (
        [
            ("Cornice_Brick_Center", -1, 0.62, False, BRICK),
            ("Cornice_Brick_Center", 1, 0.62, False, BRICK),
            ("Trim_Wall_Guard", -1, 0, False, ()),
            ("Trim_Wall_Guard", 1, 0, False, ()),
        ],
        1.0,
    ),
    "c-double": (
        [
            ("Cornice_Trim_Center", -1, 0.55, False, ()),
            ("Cornice_Trim_Center", 1, 0.55, False, ()),
            ("Cornice_Metal_Center", -1, 0, False, ()),
            ("Cornice_Metal_Center", 1, 0, False, ()),
        ],
        0.3,
    ),
}


def clear():
    """Delete everything in the scene."""
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()


def import_module(name):
    """The kit module's meshes joined into one parentless object."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(KIT, name + ".gltf"))
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == "MESH"]
    for o in meshes:
        world = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = world
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # join() frees the non-active meshes, so pick the leftovers before it runs.
    extras = [o for o in new if o.type != "MESH"]
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    for o in extras:
        bpy.data.objects.remove(o, do_unlink=True)
    return obj


def paint(obj, keep):
    """Drop wall faces; give frame faces a grey level and mark the glass.

    Nothing is returned: each remaining face keeps a (grey, is_glass) pair in
    two bmesh face layers ("grey", "glass"); build() turns them into vertex
    colors and material slots later.
    """
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    mats = [m.name.split(".")[0] if m else "" for m in obj.data.materials]

    def rule(face):
        key = mats[face.material_index] if face.material_index < len(mats) else ""
        if key in keep:
            return 0.85
        return FRAME.get(key, 0.8)

    bmesh.ops.delete(bm, geom=[f for f in bm.faces if rule(f) is None], context="FACES")
    glass = bm.faces.layers.int.new("glass")
    grey = bm.faces.layers.float.new("grey")
    for f in bm.faces:
        r = rule(f)
        f[glass] = 1 if r == "glass" else 0
        f[grey] = 0.0 if r == "glass" else r
    bm.to_mesh(obj.data)
    bm.free()


def thin(obj, collapse):
    """Planar dissolve, then collapse, keeping material seams."""
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new("dissolve", "DECIMATE")
    mod.decimate_type = "DISSOLVE"
    mod.angle_limit = math.radians(6)
    mod.delimit = {"MATERIAL"}
    bpy.ops.object.modifier_apply(modifier=mod.name)
    if collapse < 1.0:
        mod = obj.modifiers.new("collapse", "DECIMATE")
        mod.ratio = collapse
        bpy.ops.object.modifier_apply(modifier=mod.name)


def build(name, modules, collapse, mats):
    """One prefab: modules placed along the wall, merged and painted.

    Blender axes: x along the wall, y depth (negative is out of the wall),
    z up. The glTF exporter turns that into y up, z out.
    """
    pieces = []
    for module, x, z, mirror, keep in modules:
        obj = import_module(module)
        if mirror:
            # the kit's door leaves are one half; the other is its mirror
            obj.scale = (-1, 1, 1)
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            bm = bmesh.new()
            bm.from_mesh(obj.data)
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
            bm.to_mesh(obj.data)
            bm.free()
        paint(obj, keep)
        obj.location = (x, 0, z)
        pieces.append(obj)
    bpy.ops.object.select_all(action="DESELECT")
    for o in pieces:
        o.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(pieces) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = obj.data.name = name
    # one storey is 3.4 m here, 3.0 in the kit (cornices keep their size)
    if name[0] in "ws":
        obj.scale = (1, 1, STOREY / KIT_STOREY)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if name[0] == "c":
        # facade.ts hangs every cornice CORNICE_HEIGHT (1 m) under the wall's cap,
        # so a stack (guard, frieze, double band) must top out at exactly 1 m and
        # hang its extra courses below the origin instead
        top = max(v.co.z for v in obj.data.vertices)
        for v in obj.data.vertices:
            v.co.z += CORNICE_TOP - top
    thin(obj, collapse)
    # push out so the deepest glass sits just proud of the wall (y is depth,
    # positive going in)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    glass = bm.faces.layers.int.get("glass")
    grey = bm.faces.layers.float.get("grey")
    deepest = max((v.co.y for f in bm.faces if f[glass] for v in f.verts), default=None)
    shift = -(deepest + 0.03) if deepest is not None else 0.0
    for v in bm.verts:
        v.co.y += shift
    # colors and material slots (slots first: clearing them later resets every
    # face to slot 0)
    obj.data.materials.clear()
    obj.data.materials.append(mats[0])
    obj.data.materials.append(mats[1])
    col = bm.loops.layers.float_color.new("Col")
    for f in bm.faces:
        g = 0.12 if f[glass] else f[grey]
        f.material_index = 1 if f[glass] else 0
        for loop in f.loops:
            loop[col] = (g, g, g, 1.0)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    attrs = obj.data.color_attributes
    # the kit's own color layers would ride along as COLOR_1, COLOR_2
    for layer in [a for a in attrs if a.name != "Col"]:
        attrs.remove(layer)
    attrs.active_color = attrs["Col"]
    attrs.render_color_index = attrs.find("Col")
    n = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    print(f"{name}: {n} triangles")
    return obj


def main():
    """Build the facade bay modules from the kit and export them."""
    clear()
    mats = []
    # the colors only keep the exporter from merging the two (equal) materials;
    # the client replaces both
    for mname, color in (("frame", (1, 1, 1, 1)), ("glass", (0.1, 0.2, 0.25, 1))):
        m = bpy.data.materials.new(mname)
        m.use_nodes = True
        m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = color
        mats.append(m)
    objs = [build(n, mods, c, mats) for n, (mods, c) in PREFABS.items()]
    if PREVIEW:
        for i, o in enumerate(objs):
            o.location.x += (i % 8) * 5.0
            o.location.z -= (i // 8) * 4.6
        scene = bpy.context.scene
        scene.render.engine = "BLENDER_WORKBENCH"
        scene.display.shading.light = "STUDIO"
        scene.display.shading.color_type = "VERTEX"
        scene.render.resolution_x, scene.render.resolution_y = 2100, 1000
        cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
        cam.data.type = "ORTHO"
        cam.data.ortho_scale = 42
        cam.location = (18, -30, -4.5)
        cam.rotation_euler = (math.radians(90), 0, 0)
        scene.collection.objects.link(cam)
        scene.camera = cam
        scene.render.filepath = PREVIEW
        bpy.ops.render.render(write_still=True)
        return
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=OUT,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_normals=True,
        export_texcoords=False,
        export_cameras=False,
        export_lights=False,
    )
    print("wrote", OUT)


main()
