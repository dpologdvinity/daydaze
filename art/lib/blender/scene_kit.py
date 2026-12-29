"""Scene assembly helpers for Blender 5.3: floor/stack placement, scene export, interior lights.

``place`` yaws an object and snaps the union world bbox of it and its child
meshes to the floor (z=0) or onto another object's top. ``export_scene`` writes
a GLB (names and hierarchy kept, lights and extras on) and runs gltf-transform
``optimize`` without simplify/instance/flatten, so the node tree survives.
``interior_lighting`` builds the 3-light interior plan (window sun, sky fill,
one warm lamp) and returns it as JSON-serializable dicts.

Import with this directory on ``sys.path`` (``kitbash`` and ``export_pipeline``
are siblings).
"""

from __future__ import annotations

import math
import os
import subprocess
from collections.abc import Sequence
from typing import Any, NamedTuple

import bpy  # type: ignore[import-not-found]
from mathutils import Vector  # type: ignore[import-not-found]

from export_pipeline import GLTF_TRANSFORM, opt_path
from kitbash import world_bbox

MAX_REAL_LIGHTS = 4  # low-tier game budget


class Placed(NamedTuple):
    """Final world bbox corners of a placed object tree."""

    lo: Vector
    hi: Vector


def _tree(obj: Any) -> list[Any]:
    """``obj`` plus all descendants."""
    return [obj, *obj.children_recursive]


def place(obj: Any, position: tuple[float, float], yaw_deg: float, on: Any | None = None) -> Placed:
    """Set ``obj`` xy and yaw (about Z), then drop its bbox bottom to the floor or onto ``on``.

    The bbox is the union over ``obj`` and its descendant meshes. ``on`` (with
    its descendants) supplies the surface height: the top of its bbox. Z is
    adjusted through ``obj.location``, so an unparented (or unscaled-parent)
    object is assumed.
    """
    obj.location.x, obj.location.y = position
    obj.rotation_euler.z = math.radians(yaw_deg)
    bpy.context.view_layer.update()
    target = 0.0 if on is None else world_bbox(_tree(on))[1].z
    obj.location.z += target - world_bbox(_tree(obj))[0].z
    bpy.context.view_layer.update()
    lo, hi = world_bbox(_tree(obj))
    return Placed(lo, hi)


def instance_report(objs: Sequence[Any] | None = None) -> dict[str, dict[str, Any]]:
    """Meshes shared by 2+ objects: ``{mesh: {"count": n, "parents": [...], "instanced": bool}}``.

    Blender only emits EXT_mesh_gpu_instancing for linked duplicates that are
    all children of ONE Empty; ``instanced`` is True only in that case. Shared
    meshes under several parents (or none) export as plain repeated nodes.
    """
    pool = list(bpy.context.scene.objects) if objs is None else [d for o in objs for d in _tree(o)]
    groups: dict[str, list[Any]] = {}
    for o in pool:
        if o.type == "MESH":
            groups.setdefault(o.data.name, []).append(o)
    report: dict[str, dict[str, Any]] = {}
    for name, members in groups.items():
        if len(members) < 2:
            continue
        parents = sorted({m.parent.name if m.parent else "" for m in members})
        report[name] = {
            "count": len(members),
            "parents": parents,
            "instanced": len(parents) == 1 and parents[0] != "" and members[0].parent.type == "EMPTY",
        }
    return report


def export_scene(
    path: str,
    objs: Sequence[Any] | None = None,
    *,
    lights: bool = True,
    gpu_instances: bool = True,
    extras: dict[str, Any] | None = None,
    optimize: bool = True,
) -> dict[str, Any]:
    """Export the scene (or ``objs`` and their descendants) to a GLB, then optionally optimize it.

    ``extras`` is stored as custom properties on the scene and on the first
    root object for the export, written via ``export_extras``, and removed again afterwards (selection and
    active object are restored too). Hidden or out-of-view-layer objects raise ``ValueError``. Optimize runs gltf-transform
    with simplify, instance, flatten and join off (join merges same-material meshes and drops their names; keeps names, hierarchy and the
    exporter's GPU instancing) plus meshopt and WebP. Returns ``{"raw",
    "optimized", "raw_kb", "opt_kb", "instances"}``; raises ``RuntimeError`` if
    gltf-transform fails.
    """
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    roots = list(objs) if objs is not None else [o for o in bpy.context.scene.objects if o.parent is None]
    chosen = [d for r in roots for d in _tree(r)]
    if not lights:
        chosen = [o for o in chosen if o.type != "LIGHT"]
    if not chosen:
        raise ValueError("nothing to export")
    view = bpy.context.view_layer
    hidden = [o.name for o in chosen if o.name not in view.objects or o.hide_get() or o.hide_viewport]
    if hidden:  # select_set raises or the exporter silently skips them: fail with the names instead
        raise ValueError(f"cannot export hidden or out-of-view-layer objects (unhide them first): {', '.join(sorted(hidden))}")
    holders = (bpy.context.scene, roots[0]) if extras else ()
    _MISSING = object()  # sentinel: the key did not exist before, so the finally block deletes it instead of restoring a value
    prior = {(id(h), k): h.get(k, _MISSING) for h in holders for k in (extras or {})}
    saved_sel = [o for o in bpy.context.scene.objects if o.select_get()]
    saved_active = view.objects.active
    try:
        for holder in holders:
            for k, v in (extras or {}).items():
                holder[k] = v
        for o in bpy.context.scene.objects:
            o.select_set(False)
        for o in chosen:
            o.select_set(True)
        view.objects.active = chosen[0]
        with bpy.context.temp_override(selected_objects=chosen, active_object=chosen[0]):
            bpy.ops.export_scene.gltf(
                filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                export_image_format="AUTO", export_gpu_instances=gpu_instances, export_cameras=False,
                export_lights=lights, export_extras=extras is not None,
            )
    finally:  # leave the caller's scene as it was: selection, active object and custom properties
        for holder in holders:
            for k in extras or {}:
                old = prior[(id(holder), k)]
                if old is _MISSING:
                    if k in holder:
                        del holder[k]
                else:
                    holder[k] = old
        for o in bpy.context.scene.objects:
            o.select_set(o in saved_sel)
        view.objects.active = saved_active
    result: dict[str, Any] = {
        "raw": path, "optimized": None, "raw_kb": os.path.getsize(path) / 1024, "opt_kb": None,
        "instances": instance_report(roots),
    }
    if optimize:
        out = opt_path(path)
        cmd = [
            "npx", "-y", GLTF_TRANSFORM, "optimize", path, out,
            "--simplify", "false", "--instance", "false", "--flatten", "false", "--join", "false",
            "--compress", "meshopt", "--texture-compress", "webp",
            "--palette", "false", "--prune-attributes", "false",
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if proc.returncode != 0:
            raise RuntimeError(f"gltf-transform optimize failed:\n{proc.stderr[-800:]}")
        result["optimized"] = out
        result["opt_kb"] = os.path.getsize(out) / 1024
    return result


def sun_euler(direction: Vector) -> Any:
    """Euler pointing a light's -Z along ``direction``."""
    return Vector(direction).normalized().to_track_quat("-Z", "Y").to_euler()


def _new_light(
    scene: Any, name: str, kind: str, energy: float, color: tuple[float, float, float],
    location: Vector, direction: Vector | None, parent: Any | None,
) -> Any:
    """Create a light datablock and object (energy in W, color linear RGB), aim it along ``direction`` if given, link it to the scene."""
    data = bpy.data.lights.new(name, kind)
    data.energy, data.color = energy, color
    o = bpy.data.objects.new(name, data)
    o.location = location
    if direction is not None:
        o.rotation_euler = sun_euler(direction)
    o.parent = parent
    scene.collection.objects.link(o)
    return o


def interior_lighting(
    scene: Any,
    window: Any | None = None,
    lamp: tuple[float, float, float] | Any = (0.0, 0.0, 1.5),
    sun_dir: tuple[float, float, float] = (0.75, 0.15, -0.5),
    parent: Any | None = None,
) -> list[dict[str, Any]]:
    """Add window sun, shadowless sky fill and one ~2700 K point lamp; return the light plan.

    ``window`` (optional) is the glass object: it stops casting shadows so the
    sun enters. ``lamp`` is a location or an object. Raises ``ValueError`` if
    the scene would exceed 4 real lights. Sets AgX with an interior exposure
    lift. No Cycles portal is added (render-only, and it would not export).
    Plan items: name, type, energy, color, position, direction (None for point).
    """
    existing = sum(1 for o in scene.objects if o.type == "LIGHT" and o.data.type != "AREA")
    if existing + 3 > MAX_REAL_LIGHTS:
        raise ValueError(f"{existing} lights + 3 would exceed {MAX_REAL_LIGHTS}")
    if window is not None:
        window.visible_shadow = False
    head = Vector(lamp.matrix_world.translation if hasattr(lamp, "matrix_world") else lamp)
    d = Vector(sun_dir).normalized()
    sun = _new_light(scene, "Light_Sun", "SUN", 5.0, (1.0, 0.93, 0.80), -d * 6 + Vector((0, 0, 3)), d, parent)
    sun.data.angle = math.radians(1.2)
    fd = Vector((0.35, -0.1, -1.0)).normalized()
    fill = _new_light(scene, "Light_SkyFill", "SUN", 1.2, (0.72, 0.82, 1.0), Vector((0, 0, 4)), fd, parent)
    fill.data.angle = math.radians(40)
    fill.data.use_shadow = False  # no shadows in the game: a sky hemisphere is not a glTF light
    lamp_o = _new_light(scene, "Light_Lamp", "POINT", 120.0, (1.0, 0.70, 0.42), head, None, parent)
    lamp_o.data.shadow_soft_size = 0.09
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = 0.7
    bpy.context.view_layer.update()
    plan: list[dict[str, Any]] = []
    for o, direction in ((sun, d), (fill, fd), (lamp_o, None)):
        plan.append({
            "name": o.name, "type": o.data.type, "energy": float(o.data.energy),
            "color": [float(c) for c in o.data.color],
            "position": [float(c) for c in o.matrix_world.translation],
            "direction": None if direction is None else [float(c) for c in direction],
        })
    return plan
