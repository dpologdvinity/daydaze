"""Stages for the chair benchmark: preview renders (geo) and ship (bake, export, QA, final renders).

Imported by build.py; kept separate so build.py stays about geometry. Cameras are
perspective, 85 mm, on a floor disc under lookdev.studio('product').
"""

from __future__ import annotations

import json
import math
import os
import subprocess
from typing import Any

import bpy
from mathutils import Vector

import appearance
import fast_preview
import lookdev

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
FLOOR = "chair_floor"


def setup_scene(floor: bool = True) -> Any:
    """Clean render scene: product studio world, transparent film, optional floor disc."""
    sc = bpy.context.scene
    for o in [o for o in bpy.data.objects if o.type in ("LIGHT", "CAMERA")]:
        bpy.data.objects.remove(o, do_unlink=True)
    lookdev.studio(sc, "product", strength=0.4, ambient=0.4)
    sc.view_settings.view_transform = "AgX"
    sc.render.film_transparent = not floor
    for name, loc, energy, size in (("key", (-1.8, -2.0, 2.4), 260.0, 1.4), ("rim", (1.6, 2.2, 1.9), 220.0, 0.9), ("fill", (2.4, -1.6, 0.9), 40.0, 1.5)):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy, ld.size = energy, size
        lo = bpy.data.objects.new(name, ld)
        sc.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 0.5)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    if floor and FLOOR not in bpy.data.objects:
        bpy.ops.mesh.primitive_circle_add(vertices=64, radius=3.0, fill_type="NGON")
        f = bpy.context.active_object
        f.name = FLOOR
        m = bpy.data.materials.new("floor_mat")
        b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        b.inputs["Base Color"].default_value = (0.07, 0.068, 0.066, 1)
        b.inputs["Roughness"].default_value = 0.10  # glossy: reflection and contact shadow
        f.data.materials.append(m)
    return sc


def camera(az: float, el: float, dist: float, target: tuple[float, float, float] = (0, 0.05, 0.5), lens: float = 70.0, res: tuple[int, int] = (800, 1000)) -> Any:
    """Place the scene camera at azimuth `az` (deg from -Y), elevation `el`, aimed at `target`."""
    sc = bpy.context.scene
    for o in [o for o in bpy.data.objects if o.type == "CAMERA"]:
        bpy.data.objects.remove(o, do_unlink=True)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.data.lens = lens
    t = Vector(target)
    a, e = math.radians(az), math.radians(el)
    cam.location = t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = res
    return cam


def render(png: str, tier: str = "draft") -> float:
    """Render with a fast_preview tier; returns wall seconds."""
    fast_preview.apply_fast_preview(bpy.context.scene, tier, threads=2)
    return fast_preview.timed_render(bpy.context.scene, png, tier)


def set_visible(shown: list[Any], hidden: list[Any]) -> None:
    """Show/hide objects for rendering."""
    for o in shown:
        o.hide_render = False
    for o in hidden:
        o.hide_render = True


# Hand-traced upper-body outline of the near-frontal photo r3 (1280 px wide), pixels (col, row):
# back, both arms and seat down to the seat underside (row 1355). The base is excluded.
PHOTO_POLY = [(408, 125), (470, 108), (870, 108), (915, 135), (925, 330), (935, 420), (940, 745), (985, 758), (1075, 772), (1102, 830), (1092, 885),
              (1030, 905), (960, 885), (945, 950), (1008, 1000), (1012, 1260), (985, 1320), (960, 1355), (300, 1355), (255, 1320), (240, 1230), (255, 1080),
              (320, 985), (318, 935), (250, 905), (170, 880), (160, 820), (190, 760), (260, 735), (320, 745), (335, 720), (345, 590), (350, 420), (395, 350)]
CENTER_COL, SEAT_COLS, SEAT_BOTTOM_ROW = 630.0, 770.0, 1355.0  # chair axis, seat width in px, seat underside row


def front_iou(low: Any) -> dict[str, float]:
    """IoU of the model's upper-body front silhouette vs the traced photo outline.

    Scales are calibrated per axis (x: seat width 0.52 m = 770 px; y: seat underside 0.40 m to the
    back top 1.0 m = rows 1355..108), because the photo is a perspective shot of a taller chair.
    """
    import numpy as np  # noqa: PLC0415

    import ref_match as rm  # noqa: PLC0415

    sx = 0.52 / SEAT_COLS
    sz = 0.60 / (SEAT_BOTTOM_ROW - 108.0)
    loop = np.array([((c - CENTER_COL) * sx, 0.40 + (SEAT_BOTTOM_ROW - r) * sz) for c, r in PHOTO_POLY])
    fr = rm.Frame(width=400, height=620, mm_per_px=2.0, origin_px=(200.0, 600.0), view="side")
    ref = rm.rasterize_outline(loop, fr)
    mdl = rm.render_silhouette([low], fr)
    row0 = 400  # z = 0.40 m: 600 - 0.40 / 0.002
    ref[row0 + 1 :] = False
    mdl[row0 + 1 :] = False
    print("MASKSUM", int(ref.sum()), int(mdl.sum()))
    out = rm.compare_masks(ref, mdl, 2.0)
    rm.write_diff_png("/tmp/benchmark/chair/iou_front.png", ref, mdl)
    return {k: float(v) for k, v in out.items()}


def run_stage(stage: str, highs: list[Any], low: Any, mats: dict[str, Any], out: str) -> None:
    """Dispatch the named stage."""
    if stage == "geo":
        setup_scene()
        set_visible(highs, [low])
        camera(35, 18, 2.6)
        render(os.path.join(out, "high_34.png"))
        camera(90, 5, 2.8, lens=70)
        render(os.path.join(out, "high_side.png"))
        camera(0, 4, 2.8, lens=70)
        render(os.path.join(out, "high_front.png"))
        return
    if stage == "iou":
        print("IOU", json.dumps(front_iou(low)))
        return
    if stage == "ship":
        import ship  # noqa: PLC0415

        ship.run(highs, low, mats, out)
        return
    raise SystemExit(f"unknown stage {stage!r}")


__all__ = ["appearance", "json", "run_stage", "setup_scene", "subprocess"]
