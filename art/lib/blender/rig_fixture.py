"""Synthetic rigged mesh for the Blender self-tests (not used by the pipeline).

``make_rigged_tube()`` builds a closed tube 2 m tall along Z (radius 0.25), skinned to two
bones (``lower`` 0..1 m, ``upper`` 1..2 m, upper is a child of lower) with smooth weights
across the joint, a material with a checker base color, and an action ``bend`` that
bends ``upper`` 70 degrees about its local X (a real bend, not a twist). Used by test_kitbash.py and test_optimize_model.py.
"""

from __future__ import annotations

import math
from typing import Any

import bmesh  # type: ignore[import-not-found]
import bpy  # type: ignore[import-not-found]


def make_rigged_tube(rings: int = 40, around: int = 24, with_weights: bool = True) -> tuple[Any, Any]:
    """Return (armature object, mesh object). The mesh has an Armature modifier and vertex groups ``lower``/``upper``."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    grid = [[bm.verts.new((0.25 * math.cos(2 * math.pi * j / around), 0.25 * math.sin(2 * math.pi * j / around), 2.0 * i / (rings - 1)))
             for j in range(around)] for i in range(rings)]
    for i in range(rings - 1):
        for j in range(around):
            j2 = (j + 1) % around
            f = bm.faces.new((grid[i][j], grid[i][j2], grid[i + 1][j2], grid[i + 1][j]))
            for lp in f.loops:  # cylindrical UVs, one seam (the importer-style split is tested separately)
                lp[uv].uv = (lp.vert.co.x + 0.5, lp.vert.co.z / 2)
    for ring in (grid[0], grid[-1]):  # caps keep the tube closed
        bm.faces.new(ring[::-1] if ring is grid[0] else ring)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("tube")
    bm.to_mesh(me)
    bm.free()
    mat = bpy.data.materials.new("tube_mat")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.8, 0.3, 0.2, 1)
    me.materials.append(mat)
    ob = bpy.data.objects.new("tube", me)
    bpy.context.scene.collection.objects.link(ob)
    arm_data = bpy.data.armatures.new("rig")
    arm = bpy.data.objects.new("rig", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    lower = arm_data.edit_bones.new("lower")
    lower.head, lower.tail = (0, 0, 0), (0, 0, 1)
    upper = arm_data.edit_bones.new("upper")
    upper.head, upper.tail, upper.parent = (0, 0, 1), (0, 0, 2), lower
    bpy.ops.object.mode_set(mode="OBJECT")
    if with_weights:
        gl, gu = ob.vertex_groups.new(name="lower"), ob.vertex_groups.new(name="upper")
        for v in me.vertices:
            t = min(max((v.co.z - 0.8) / 0.4, 0.0), 1.0)
            t = t * t * (3 - 2 * t)
            gl.add([v.index], 1.0 - t, "REPLACE")
            gu.add([v.index], t, "REPLACE")
    ob.parent = arm
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    arm.animation_data_create()  # keyframe 70 degrees at frame 10 so qa/optimizer pose tests have a real action
    act = bpy.data.actions.new("bend")
    arm.animation_data.action = act
    pb = arm.pose.bones["upper"]
    pb.rotation_mode = "XYZ"
    for frame, ang in ((1, 0.0), (10, math.radians(70))):
        pb.rotation_euler = (ang, 0, 0)
        pb.keyframe_insert("rotation_euler", frame=frame)
    return arm, ob


def pose_bent(arm: Any, bent: bool) -> None:
    """Pose the ``upper`` bone 70 degrees about its local X (or back to rest) without touching the action."""
    arm.animation_data.action = None
    arm.data.pose_position = "POSE"
    pb = arm.pose.bones["upper"]
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = (math.radians(70) if bent else 0.0, 0, 0)
    bpy.context.view_layer.update()
