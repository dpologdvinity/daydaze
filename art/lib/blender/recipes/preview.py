"""Flat material previews and CG-vs-photo side-by-side comparison (Blender 5.3).

`flat_render` shoots a material (made by a factory, after the scene reset) on a plane from straight above with a raking
key light (so bump reads), at the same framing as a flat texture photo.
`side_by_side` joins that render (left) with a real reference photo (right),
center-cropped to 4:3, into one PNG. Used by compare_refs.py to judge recipes
against CC0 photos from Poly Haven / ambientCG, not by feel.
"""

from __future__ import annotations

from collections.abc import Callable

import bpy
import numpy as np

from . import common as c


def flat_render(make: Callable[[], bpy.types.Material], path: str, width: float = 0.8, sun_deg: float = 35.0) -> None:
    """Render `mat` on a width x 0.75*width plane seen top-down in 480x360."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device, sc.cycles.samples, sc.cycles.use_denoising = "CPU", 24, True
    sc.render.threads_mode, sc.render.threads = "FIXED", 2
    sc.render.resolution_x, sc.render.resolution_y = 480, 360
    sc.view_settings.view_transform = "AgX"
    w = bpy.data.worlds.new("W")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.85, 0.84, 0.82, 1)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6
    bpy.ops.mesh.primitive_plane_add(size=1)
    p = bpy.context.active_object
    p.scale = (width, width * 0.75, 1)
    bpy.ops.object.transform_apply(scale=True)
    p.data.materials.append(make())
    ld = bpy.data.lights.new("Key", "AREA")
    ld.energy, ld.size = 70.0, 1.5
    lo = bpy.data.objects.new("Key", ld)
    bpy.context.collection.objects.link(lo)
    import math

    el = math.radians(sun_deg)
    lo.location = (1.6 * math.cos(el), -0.6, 1.6 * math.sin(el) + 0.3)
    c.aim(lo, (0, 0, 0))
    cd = bpy.data.cameras.new("Cam")
    cd.type, cd.ortho_scale = "ORTHO", width
    co = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(co)
    co.location = (0, 0, 2.0)
    sc.camera = co
    c.render(path)


def _load(path: str) -> np.ndarray:
    """Load an image as float RGBA (h, w, 4), rows bottom-up as Blender stores them."""
    img = bpy.data.images.load(path)
    w, h = img.size
    a = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)


def _fit(a: np.ndarray, w: int, h: int) -> np.ndarray:
    """Center-crop to 4:3 then nearest-neighbor resample to w x h."""
    ah, aw = a.shape[:2]
    cw = min(aw, int(ah * w / h))
    ch = int(cw * h / w)
    y0, x0 = (ah - ch) // 2, (aw - cw) // 2
    a = a[y0 : y0 + ch, x0 : x0 + cw]
    yi = (np.arange(h) * ch / h).astype(int)
    xi = (np.arange(w) * cw / w).astype(int)
    return a[yi][:, xi]


def side_by_side(cg_path: str, ref_path: str, out_path: str) -> None:
    """Write cg (left) | ref (right) as a PNG."""
    left = _load(cg_path)
    right = _fit(_load(ref_path), left.shape[1], left.shape[0])
    both = np.concatenate([left, right], axis=1)
    img = bpy.data.images.new("cmp", both.shape[1], both.shape[0])
    img.pixels.foreach_set(both.ravel())
    img.filepath_raw = out_path
    img.file_format = "PNG"
    img.save()
