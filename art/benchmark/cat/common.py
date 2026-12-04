"""Shared helpers for the cat benchmark (Blender 5.3, headless): load, normalize, three-view studio renders.

Static models go through kitbash.normalize. Skinned models cannot (it transforms mesh data only, which
would detach the mesh from the armature), so `load_skinned` scales the ARMATURE object instead and keeps
bone rest data and animation keys untouched. Downloads are imported as data, never executed.
"""

from __future__ import annotations

import math
import sys
from pathlib import Path
from typing import Any

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "art" / "lib" / "blender"))
import fast_preview  # noqa: E402
import kitbash  # noqa: E402
import lookdev  # noqa: E402

# (azimuth deg from -Y toward +X, elevation deg, distance factor, aim: 0 body centre, 1 face)
VIEWS = {"side": (90.0, 5.0, 1.0, 0), "threeq": (40.0, 18.0, 1.0, 0), "face": (15.0, 8.0, 0.32, 1)}


def meshes_of(objs: list[Any] | None = None) -> list[Any]:
    """Live mesh objects (all of them in the file when objs is None)."""
    src = bpy.data.objects if objs is None else objs
    return [o for o in src if o.type == "MESH" and o.name in bpy.data.objects]


def load_static(src: str, length_m: float, long_axis: str = "Y", forward: str = "-Y") -> list[Any]:
    """Import <src>/scene.gltf and normalize the longest extent to length_m, feet on z=0, front toward -Y."""
    kitbash.clean_scene()
    objs = kitbash.import_asset(Path(src) / "scene.gltf")
    kitbash.normalize(objs, length_m=length_m, long_axis=long_axis, forward=forward)
    align_yaw(objs, length_m)
    return list(objs)


def align_yaw(objs: list[Any], length_m: float) -> float:
    """Turn a diagonally posed model about Z so its body axis lies on Y, head toward -Y, then rescales to length_m with the feet on z=0; returns the turn in degrees.

    kitbash.normalize only swaps axes in quarter turns, so a walking cat photographed at an angle stays diagonal
    (bbox 0.59 m wide for a 0.75 m cat). The axis is the first principal axis of the vertices in XY; the head
    end is the one whose outer quarter is higher (ears and raised head), the tail end hangs lower.
    """
    pts = np.array([[v.co.x, v.co.y, v.co.z] for o in objs if o.type == "MESH" for v in o.data.vertices])
    xy = pts[:, :2] - pts[:, :2].mean(axis=0)
    w, vec = np.linalg.eigh(np.cov(xy.T))
    main = vec[:, int(np.argmax(w))]
    ang = math.atan2(main[1], main[0])  # angle of the long axis from +X
    rot = Matrix.Rotation(math.pi / 2 - ang, 4, "Z")  # long axis -> +Y
    xyr = (np.array(rot.to_3x3())[:2, :2] @ xy.T).T
    top = xyr[:, 1] > np.quantile(xyr[:, 1], 0.75)
    bot = xyr[:, 1] < np.quantile(xyr[:, 1], 0.25)
    if pts[top, 2].mean() > pts[bot, 2].mean():  # head at +Y: turn half a revolution so it faces -Y
        rot = Matrix.Rotation(math.pi, 4, "Z") @ rot
    for o in objs:
        if o.type == "MESH":
            o.data.transform(rot)
    lo, hi = kitbash.world_bbox([o for o in objs if o.type == "MESH"])
    scale = length_m / max(hi - lo)  # the turn changed the longest extent: rescale so nose to tail tip is length_m
    shift = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    for o in objs:
        if o.type == "MESH":
            o.data.transform(Matrix.Scale(scale, 4) @ Matrix.Translation(-shift))
    return math.degrees(math.pi / 2 - ang)


def load_skinned(src: str, length_m: float) -> tuple[Any, list[Any]]:
    """Import a rigged glTF, drop helper objects, scale the armature so the mesh's longest extent is length_m.

    Returns (armature, skinned meshes). Feet are put on z=0 by moving the armature (animation keys untouched).
    """
    kitbash.clean_scene()
    bpy.ops.import_scene.gltf(filepath=str(Path(src) / "scene.gltf"))
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    for o in [o for o in bpy.data.objects if o.type == "MESH" and not o.vertex_groups]:  # importer's bone-shape icosphere
        bpy.data.objects.remove(o)
    meshes = meshes_of()
    # flatten the empties above the armature but keep its world transform
    mw = arm.matrix_world.copy()
    arm.parent = None
    arm.matrix_world = mw
    for o in [o for o in bpy.data.objects if o.type == "EMPTY"]:
        bpy.data.objects.remove(o)
    bpy.context.view_layer.update()
    lo, hi = kitbash.world_bbox(meshes)
    size = hi - lo
    s = length_m / max(size)
    arm.scale = (arm.scale[0] * s, arm.scale[1] * s, arm.scale[2] * s)
    arm.location = Vector(arm.location) * s
    bpy.context.view_layer.update()
    lo, hi = kitbash.world_bbox(meshes)
    arm.location -= Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    bpy.context.view_layer.update()
    return arm, meshes


def render_views(objs: list[Any], prefix: str, out: Path, quality: str = "draft", views: dict[str, tuple[float, float, float, int]] | None = None) -> None:
    """Studio render of `objs` from the three fixed views (same cameras for before and after)."""
    sc = bpy.context.scene
    lookdev.studio(sc, "product", ambient=0.9)
    bpy.ops.mesh.primitive_plane_add(size=10, location=(0, 0, 0))
    ground = bpy.context.object
    mat = bpy.data.materials.new("ground")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.42, 0.40, 0.38, 1)
    mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9
    ground.data.materials.append(mat)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.data.lens = 70
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 960, 720
    meshes = [m for m in meshes_of(objs) if m is not ground]
    lo, hi = bbox_eval(meshes)
    centre = (lo + hi) / 2
    face = Vector((0, lo.y + 0.12 * (hi.y - lo.y), lo.z + 0.78 * (hi.z - lo.z)))  # head: front of the body, upper part
    base = max(hi - lo) * 3.0
    for name, (az, el, dist, aim) in (views or VIEWS).items():
        a, e = math.radians(az), math.radians(el)
        tgt = face if aim else centre
        d = base * dist
        cam.location = tgt + Vector((d * math.sin(a) * math.cos(e), -d * math.cos(a) * math.cos(e), d * math.sin(e)))
        cam.rotation_euler = (tgt - cam.location).to_track_quat("-Z", "Y").to_euler()
        fast_preview.apply_fast_preview(sc, quality, threads=3)
        sc.render.filepath = str(out / f"{prefix}_{name}.png")
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(ground)
    bpy.data.objects.remove(cam)


def bbox_eval(meshes: list[Any]) -> tuple[Vector, Vector]:
    """World bbox of the DEFORMED (evaluated) meshes, so a posed or armature-scaled cat is measured as drawn."""
    dg = bpy.context.evaluated_depsgraph_get()
    pts: list[Vector] = []
    for m in meshes:
        ev = m.evaluated_get(dg)
        pts += [ev.matrix_world @ Vector(c) for c in ev.bound_box]
    return (Vector((min(p[i] for p in pts) for i in range(3))), Vector((max(p[i] for p in pts) for i in range(3))))
