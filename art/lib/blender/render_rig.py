"""Neutral studio renders for any Blender asset (Blender 5.3, headless CPU Cycles).

``studio_render(objs, out, views=...)``: area key + rim + fill on a gray
backdrop, camera framed from the objects' bounding sphere, one PNG per view
(``out`` gets ``_<i>`` before the extension when several views are given).
``turntable_contact_sheet(objs, out, n=8)``: n azimuths tiled into one PNG.
``compare_sheet(a_png, b_png, out)``: two images side by side (Blender vs game).
Only the listed objects render; everything else is hidden temporarily.
"""

from __future__ import annotations

import math
import os
from collections.abc import Sequence
from typing import Any

import bpy
import numpy as np
from mathutils import Vector

from bake_pipeline import write_png

# (azimuth degrees from -Y axis, elevation degrees)
# One three-quarter view; pass several (azimuth, elevation) pairs for a turntable.
DEFAULT_VIEWS: tuple[tuple[float, float], ...] = ((35.0, 22.0),)
STUDIO = "STUDIO_"  # name prefix of every temporary studio object, so _clear_studio can remove exactly those


def _bounds(objs: Sequence[Any]) -> tuple[Vector, float]:
    """Return (center, radius) of the objects' combined world bounding box (radius floored at 1 mm)."""
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector((min(p[i] for p in pts) for i in range(3)))
    hi = Vector((max(p[i] for p in pts) for i in range(3)))
    return (lo + hi) / 2, max((hi - lo).length / 2, 1e-3)


def _clear_studio() -> None:
    """Delete every object a previous studio build created (name starts with STUDIO)."""
    for o in [o for o in bpy.data.objects if o.name.startswith(STUDIO)]:
        bpy.data.objects.remove(o, do_unlink=True)


def _area(name: str, loc: Vector, target: Vector, energy: float, size: float) -> None:
    """Add an area light aimed at the studio center."""
    light = bpy.data.lights.new(name, "AREA")
    light.energy, light.size = energy, size
    ob = bpy.data.objects.new(name, light)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (target - loc).to_track_quat("-Z", "Y").to_euler()


def _build_studio(center: Vector, radius: float, floor_z: float) -> None:
    """Build the gray floor and three-point area lights sized to the asset's radius."""
    _clear_studio()
    scene = bpy.context.scene
    r = radius
    floor_mat = bpy.data.materials.new(STUDIO + "grey")
    floor_mat.use_nodes = True
    floor_mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.25, 0.25, 0.25, 1)
    floor_mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9
    bpy.ops.mesh.primitive_plane_add(size=r * 40, location=(center.x, center.y, floor_z))
    plane = bpy.context.active_object
    plane.name = STUDIO + "floor"
    plane.data.materials.append(floor_mat)
    _area(STUDIO + "key", center + Vector((r * 2.5, -r * 2.5, r * 3)), center, 120 * r * r, r * 3)
    _area(STUDIO + "rim", center + Vector((-r * 3, r * 2.5, r * 2)), center, 150 * r * r, r * 2)
    _area(STUDIO + "fill", center + Vector((-r * 3, -r * 3, r)), center, 30 * r * r, r * 4)
    world = scene.world or bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.18, 0.18, 0.2, 1)
    bg.inputs["Strength"].default_value = 1.0


def _setup_render(res: int, samples: int) -> None:
    """Configure Cycles (CPU, denoised) at res pixels square and the given sample count."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.seed = 0
    sc.render.threads_mode = "FIXED"
    sc.render.threads = 3
    sc.render.resolution_x = sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = "Standard"  # matches how the game shows sRGB
    sc.render.image_settings.file_format = "PNG"


def studio_render(
    objs: Sequence[Any],
    out: str,
    views: Sequence[tuple[float, float]] = DEFAULT_VIEWS,
    res: int = 768,
    samples: int = 48,
) -> list[str]:
    """Render ``objs`` from each (azimuth, elevation) view; returns the PNG paths."""
    sc = bpy.context.scene
    center, radius = _bounds(objs)
    floor_z = min((o.matrix_world @ Vector(c)).z for o in objs for c in o.bound_box)
    _build_studio(center, radius, floor_z - 0.001)
    _setup_render(res, samples)
    keep = {o.name for o in objs}
    hidden = [o for o in sc.objects if o.type in {"MESH", "CURVE"} and o.name not in keep and not o.name.startswith(STUDIO)]
    prev = [(o, o.hide_render) for o in hidden]
    for o in hidden:
        o.hide_render = True
    cam_data = bpy.data.cameras.new(STUDIO + "cam")
    cam_data.lens = 70
    cam = bpy.data.objects.new(STUDIO + "cam", cam_data)
    sc.collection.objects.link(cam)
    sc.camera = cam
    dist = radius / math.sin(math.atan(18.0 / 70.0)) * 1.15  # sensor 36 mm, 70 mm lens
    stem, ext = os.path.splitext(out)
    paths: list[str] = []
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    try:
        for i, (az, el) in enumerate(views):
            a, e = math.radians(az), math.radians(el)
            cam.location = center + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
            cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
            path = out if len(views) == 1 else f"{stem}_{i}{ext}"
            sc.render.filepath = path
            bpy.ops.render.render(write_still=True)
            paths.append(path)
    finally:
        for o, h in prev:
            o.hide_render = h
        _clear_studio()  # also removes the camera (STUDIO_ prefix)
    return paths


def _load_rgba(path: str) -> np.ndarray:
    """Load a PNG as a float RGBA numpy array (rows bottom-up, as Blender stores them)."""
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    buf = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(buf)
    bpy.data.images.remove(img)
    return buf.reshape(h, w, 4)


def _tile(images: Sequence[np.ndarray], cols: int) -> np.ndarray:
    """Tile equally sized RGBA images into a contact sheet with cols columns."""
    h, w, _ = images[0].shape
    rows = math.ceil(len(images) / cols)
    sheet = np.zeros((rows * h, cols * w, 4), dtype=np.float32)
    sheet[..., 3] = 1.0
    for i, im in enumerate(images):
        r, c = divmod(i, cols)
        sheet[(rows - 1 - r) * h : (rows - r) * h, c * w : (c + 1) * w] = im  # row 0 = bottom
    return sheet


def _write_srgb_png(path: str, rgba: np.ndarray) -> None:
    """Write pixels read from 8-bit sRGB PNGs back out unchanged (Blender returns them undecoded)."""
    write_png(path, rgba, 8)


def turntable_contact_sheet(objs: Sequence[Any], out: str, n: int = 8, res: int = 384, elevation: float = 20.0) -> str:
    """Render ``n`` azimuths (evenly spaced) and tile them into one PNG at ``out``."""
    tmp = os.path.splitext(out)[0] + "_turn.png"
    views = [(360.0 * i / n, elevation) for i in range(n)]
    frames = [_load_rgba(p) for p in studio_render(objs, tmp, views, res=res, samples=24)]
    _write_srgb_png(out, _tile(frames, 4 if n >= 8 else n))
    for p in [os.path.splitext(tmp)[0] + f"_{i}.png" for i in range(n)]:
        os.remove(p)
    return out


def compare_sheet(blender_png: str, game_png: str, out: str) -> str:
    """Put a Blender render and a game screenshot side by side (resized to equal height)."""
    ims = [_load_rgba(blender_png), _load_rgba(game_png)]
    h = min(im.shape[0] for im in ims)
    resized = []
    for im in ims:
        idx = np.linspace(0, im.shape[0] - 1, h).astype(int)
        w = int(im.shape[1] * h / im.shape[0])
        jdx = np.linspace(0, im.shape[1] - 1, w).astype(int)
        resized.append(im[idx][:, jdx])
    sheet = np.concatenate(resized, axis=1)
    _write_srgb_png(out, sheet)
    return out
