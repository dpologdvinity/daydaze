"""Self-check for doll_hair.py's clear_eyes (#1102) on the shipped models:

    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/test_clear_eyes.py

For each CLEAR_EYES style on both dolls, no hair may lie between the visible
part of either eye and a camera straight ahead or 40 degrees to either side.
Rays run from the eye's surface toward the camera; a point the doll's own
lids or nose already hide is skipped. Hair cards count whole, alpha or not. Needs the optimized models in
public/models/doll (not the raw build); fails with a list of the styles and
views that still have hair over an eye.
"""

import math
import os
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

DOLL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "public", "models", "doll")
# doll_hair.CLEAR_EYES (that module needs a built doll to import)
STYLES = ("long-straight", "mid-wavy")
VIEWS = (0, 40, -40)  # camera yaw in degrees: straight ahead and 40 degrees to each side


def load(path):
    """Imports a GLB and returns its mesh objects."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before and o.type == "MESH"]


def tree(objects):
    """A BVH of the objects' evaluated meshes, in world space."""
    dg = bpy.context.evaluated_depsgraph_get()
    verts, polys = [], []
    for ob in objects:
        me = ob.evaluated_get(dg).to_mesh()
        base = len(verts)
        verts += [ob.matrix_world @ v.co for v in me.vertices]
        polys += [[base + i for i in p.vertices] for p in me.polygons]
    return BVHTree.FromPolygons(verts, polys)


failed = []
for sfx in ("", "-m"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    doll = load(os.path.join(DOLL, f"body{sfx}.glb"))
    eyes = next(o for o in doll if o.name == "Eyes")
    body = tree([o for o in doll if o is not eyes])
    points = [(eyes.matrix_world @ v.co, eyes.matrix_world.to_3x3() @ v.normal) for v in eyes.data.vertices]
    for style in STYLES:
        hair_obs = load(os.path.join(DOLL, f"hair-{style}{sfx}.glb"))
        hair = tree(hair_obs)
        for view in VIEWS:
            a = math.radians(view)
            # toward a camera a little above eye height, as the closet's
            to_cam = Vector((math.sin(a), -math.cos(a), 0.15)).normalized()
            seen = blocked = 0
            for p, n in points:
                if n.dot(to_cam) < 0.2:
                    continue
                start = p + to_cam * 0.0005
                if body.ray_cast(start, to_cam, 1.0)[0] is not None:
                    continue
                seen += 1
                if hair.ray_cast(start, to_cam, 1.0)[0] is not None:
                    blocked += 1
            print(f"hair-{style}{sfx} at {view:+d} deg: {blocked} of {seen} eye points behind hair", flush=True)
            if blocked:
                failed.append(f"hair-{style}{sfx} at {view:+d} deg")
        for ob in hair_obs:
            bpy.data.objects.remove(ob)

if failed:
    sys.exit("hair over the eyes: " + ", ".join(failed))
print("clear_eyes: both eyes clear on every style and view")
