"""Probe a hair glTF (objects, tris, materials, images, bounds) and render it
untouched from front, three-quarter and back with Cycles.

blender -b --factory-startup --python-exit-code 1 --python probe.py -- <gltf> <out-prefix> [render]
"""

import math
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1 :]
path, prefix = args[0], args[1]
do_render = len(args) > 2

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=path)
deps = bpy.context.evaluated_depsgraph_get()
lo = Vector((1e9,) * 3)
hi = Vector((-1e9,) * 3)
for ob in bpy.data.objects:
    if ob.type != "MESH":
        continue
    ev = ob.evaluated_get(deps)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    pts = [ob.matrix_world @ v.co for v in me.vertices]
    olo = Vector([min(p[i] for p in pts) for i in range(3)])
    ohi = Vector([max(p[i] for p in pts) for i in range(3)])
    lo = Vector([min(lo[i], olo[i]) for i in range(3)])
    hi = Vector([max(hi[i], ohi[i]) for i in range(3)])
    mats = []
    for m in ob.data.materials:
        imgs = [f"{n.image.name}{tuple(n.image.size)}" for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image] if m and m.node_tree else []
        mats.append(f"{m.name if m else None}[{m.blend_method if m else ''}] {imgs}")
    print(f"OBJ {ob.name!r} tris={len(me.loop_triangles)} verts={len(me.vertices)} lo={tuple(round(c, 3) for c in olo)} hi={tuple(round(c, 3) for c in ohi)} mats={mats}")
    ev.to_mesh_clear()
print(f"ALL lo={tuple(round(c, 3) for c in lo)} hi={tuple(round(c, 3) for c in hi)}")

if do_render:
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 16
    sc.render.resolution_x = sc.render.resolution_y = 640
    sc.render.film_transparent = False
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.55, 0.55, 0.6, 1)
    sc.world = world
    centre = (lo + hi) / 2
    size = max(hi - lo)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.data.type = "ORTHO"
    cam.data.clip_end = 10000
    cam.data.ortho_scale = size * 1.15
    sc.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    sc.collection.objects.link(sun)
    # glTF imports +y up -> blender z up, model faces -y (blender) usually
    for name, deg in (("front", 0), ("3q", 35), ("side", 90), ("back", 180)):
        a = math.radians(deg)
        d = Vector((math.sin(a), -math.cos(a), 0))
        cam.location = centre + d * size * 3
        cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
        sun.rotation_euler = (-(d + Vector((0.3, 0, 0.8)))).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{prefix}_{name}.png"
        bpy.ops.render.render(write_still=True)
