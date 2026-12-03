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
    lookdev.studio(sc, "product", strength=1.0, ambient=0.8)
    sc.view_settings.view_transform = "AgX"
    sc.render.film_transparent = not floor
    if floor and FLOOR not in bpy.data.objects:
        bpy.ops.mesh.primitive_circle_add(vertices=64, radius=1.6, fill_type="NGON")
        f = bpy.context.active_object
        f.name = FLOOR
        m = bpy.data.materials.new("floor_mat")
        b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        b.inputs["Base Color"].default_value = (0.42, 0.40, 0.38, 1)
        b.inputs["Roughness"].default_value = 0.8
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
    if stage == "ship":
        import ship  # noqa: PLC0415

        ship.run(highs, low, mats, out)
        return
    raise SystemExit(f"unknown stage {stage!r}")


__all__ = ["appearance", "json", "run_stage", "setup_scene", "subprocess"]
