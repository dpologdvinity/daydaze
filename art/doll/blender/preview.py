"""Dev-only: renders the built doll GLB in Blender for a quick look.

    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/preview.py -- face out.png
Views: face, profile, head, headback, head3q, chest, feet, body, back, side, eye,
eyeside, eye3q.

Options after the output path (key=value): sex=m (the man), show=Hair_waves,
Bottom_flares (parts to import), res, samples, and any shape key name to set
it (for example blink=1). Renders with Cycles on the CPU, so a view takes a
few seconds. A flat script; reads the raw build in .cache/out.
"""

import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, ".cache", "out")
args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
view = args[0] if args else "face"
out = args[1] if len(args) > 1 else f"/tmp/doll-{view}.png"
keys = dict(a.split("=") for a in args[2:])

bpy.ops.wm.read_factory_settings(use_empty=True)
sfx = "-m" if keys.get("sex") == "m" else ""  # sex=m: the man's files
bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, f"body{sfx}.glb"))
# show=Hair_waves,Bottom_flares imports those parts (hair-waves.glb, ...)
for part in filter(None, keys.get("show", "").split(",")):
    kind, name = part.split("_", 1)
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, f"{kind.lower()}-{name}{sfx}.glb"))
for ob in bpy.data.objects:
    if ob.type == "MESH" and ob.data.shape_keys:
        for kb in ob.data.shape_keys.key_blocks:
            # (tuck_ keys predate the cover masks of doll_outfits.py; no current
            # garment has one, so this only matters for old exports)
            shown = {"tuck_" + n.split("_", 1)[1] for n in keys.get("show", "").split(",") if n}
            if kb.name.startswith("tuck_"):
                kb.value = 1.0 if kb.name in shown else 0.0
            if kb.name in keys:
                kb.value = float(keys[kb.name])

# Material-name prefix -> base color override for the preview. (The camera
# view entries that follow are leftovers that match no material, so they do
# nothing; the real views are in VIEWS below.)
skin = {
    "skin": (0.78, 0.55, 0.42, 1),
    "lashes": (0.02, 0.01, 0.01, 1),
    # whole head and shoulders, for judging hair from the front, back and side
    "head": ((0, -1.5, 1.45), (0, 0, 1.4), 30),
    "headback": ((0, 1.5, 1.45), (0, 0, 1.4), 30),
    "head3q": ((-1.1, -1.1, 1.45), (0, 0, 1.4), 30),
    "eye": (0.25, 0.15, 0.08, 1),
}
for m in bpy.data.materials:
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if not bsdf:
        continue
    for k in skin:
        if m.name.startswith(k):
            bsdf.inputs["Base Color"].default_value = skin[k]
    if m.name == "cornea":
        bsdf.inputs["Alpha"].default_value = 0.08
        bsdf.inputs["Roughness"].default_value = 0.02

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = int(keys.get("samples", 24))
scene.cycles.device = "CPU"
res = int(keys.get("res", 640))
scene.render.resolution_x = res
scene.render.resolution_y = res if view not in ("body", "back", "side") else 960
scene.render.filepath = out
world = bpy.data.worlds.new("w")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.35, 0.3, 0.4, 1)
scene.world = world

VIEWS = {
    "face": ((0, -0.75, 1.56), (0, 0, 1.55), 22),
    "profile": ((-0.75, 0, 1.56), (0, 0, 1.55), 22),
    # whole head and shoulders, for judging hair from the front, back and side
    "head": ((0, -1.5, 1.45), (0, 0, 1.4), 30),
    "headback": ((0, 1.5, 1.45), (0, 0, 1.4), 30),
    "head3q": ((-1.1, -1.1, 1.45), (0, 0, 1.4), 30),
    # the chest, for judging skin clearance under a jacket
    "chest": ((0, -1.3, 1.3), (0, 0, 1.3), 30),
    "eye": ((0.03, -0.3, 1.565), (0.03, 0, 1.56), 22),
    # the left eye from the side and three-quarter, for judging lash cards
    "eyeside": ((0.3, -0.12, 1.555), (0.03, -0.12, 1.553), 8),
    "eye3q": ((0.22, -0.3, 1.565), (0.03, -0.12, 1.553), 10),
    # the ankles and shoes, for judging cloth tucked into them
    "feet": ((0.35, -1.0, 0.25), (0.05, 0, 0.12), 30),
    "body": ((0, -3.6, 1.0), (0, 0, 0.88), 30),
    "back": ((0, 3.6, 1.0), (0, 0, 0.88), 30),
    "side": ((-3.6, 0, 1.0), (0, 0, 0.88), 30),
}
loc, aim, fov = VIEWS[view]
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
scene.collection.objects.link(cam)
cam.location = loc
cam.data.angle = math.radians(fov)
direction = Vector(aim) - Vector(loc)
cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
scene.camera = cam
for name, at, power in (("key", (1.5, -2.5, 2.5), 400), ("fill", (-2, -1.5, 1.5), 120)):
    light = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA"))
    light.data.energy = power
    light.data.size = 1.5
    light.location = at
    light.rotation_euler = (Vector((0, 0, 1.3)) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(light)
bpy.ops.render.render(write_still=True)
print("rendered", out)
