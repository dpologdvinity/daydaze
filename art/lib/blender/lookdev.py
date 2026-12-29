"""Procedural studio lighting for glossy and chrome parts (no HDRI file needed).

A mirror-like surface shows only what is around it. In a plain dark or flat
world a chrome part reflects black, so it renders as a black box. `studio()`
computes (numpy) a vertical gradient plus bright rectangular "softbox" panels
(analytic rectangles in azimuth/elevation) into a float equirect image in
memory and wires it to an Environment Texture, so metals and clear coats pick
up bright shapes and varied reflections. Why an image and not world math
nodes: Cycles bakes world node trees into a coarse map, which showed up as
stair-stepped panel edges in chrome; an image is sampled bilinearly.

    import lookdev
    lookdev.studio(bpy.context.scene, "product")   # white cove + softboxes
    lookdev.studio(scene, "outdoor_overcast")      # even bright sky, soft ground
    lookdev.studio(scene, "golden_hour")           # warm low sun + blue zenith

Replaces `scene.world`. It adds no lights, so remove any old area lights if
you do not want them on top. Azimuth is atan2(y, x) of the direction, elevation
asin(z) (Z up). Panels may cross the +-180 deg seam.
"""

from __future__ import annotations

from dataclasses import dataclass

import bpy
import numpy as np

# Linear RGB triple.
RGB = tuple[float, float, float]


@dataclass(frozen=True)
class Panel:
    """A rectangular emitter on the sky sphere (angles in degrees)."""

    az: float
    el: float
    width: float
    height: float
    strength: float
    color: RGB = (1.0, 1.0, 1.0)


@dataclass(frozen=True)
class Rig:
    """Gradient (floor, horizon, zenith colors) plus panels."""

    floor: RGB
    horizon: RGB
    zenith: RGB
    panels: tuple[Panel, ...]
    strength: float = 1.0


RIGS: dict[str, Rig] = {
    "product": Rig(
        floor=(0.30, 0.30, 0.31), horizon=(0.55, 0.55, 0.56), zenith=(0.75, 0.75, 0.76),
        panels=(
            Panel(-65, 38, 55, 32, 9.0),                      # key softbox
            Panel(105, 28, 40, 24, 6.0),                      # opposite fill
            Panel(0, 72, 100, 22, 7.0),                       # overhead strip
            Panel(-15, 7, 80, 7, 5.0),                        # low horizon strip, gives chrome a bright band
            Panel(145, 45, 25, 25, 4.0, (1.0, 0.92, 0.82)),   # warm kicker
        ),
    ),
    "outdoor_overcast": Rig(
        floor=(0.18, 0.17, 0.15), horizon=(0.80, 0.84, 0.90), zenith=(1.00, 1.00, 1.00),
        panels=(Panel(-30, 55, 90, 50, 1.5, (0.95, 0.97, 1.0)),),  # a brighter patch where the sun hides
        strength=1.0,
    ),
    "golden_hour": Rig(
        floor=(0.12, 0.08, 0.05), horizon=(1.00, 0.52, 0.22), zenith=(0.20, 0.35, 0.70),
        panels=(
            Panel(-50, 12, 9, 9, 60.0, (1.0, 0.62, 0.28)),    # low sun
            Panel(110, 35, 70, 30, 1.2, (0.55, 0.7, 1.0)),    # cool sky fill opposite the sun
        ),
        strength=1.0,
    ),
}


def _radiance(rig: Rig, width: int = 2048, ambient: float = 1.0) -> np.ndarray:
    """Equirectangular float radiance (h, w, 4), row 0 = nadir, as Blender's Environment Texture reads it."""
    h = width // 2
    u = (np.arange(width) + 0.5) / width
    v = (np.arange(h) + 0.5) / h
    phi = (u - 0.5) * 2 * np.pi  # Blender: u = atan2(dir.y, -dir.x) / 2pi + 0.5
    az = np.arctan2(np.sin(phi), -np.cos(phi))[None, :]  # atan2(y, x) of the direction
    el = ((v - 0.5) * np.pi)[:, None]
    # gradient: nadir -> horizon -> zenith, floor color held below -10 deg
    t = np.clip(el / (np.pi / 2), -1, 1)
    f, hz, z = (np.array(c) * ambient for c in (rig.floor, rig.horizon, rig.zenith))  # panels are not scaled
    k = np.clip((t + 0.15) / 0.15, 0, 1)[..., None]  # floor -> horizon over a band around the horizon
    sky = hz + (z - hz) * np.clip(t, 0, 1)[..., None]
    img = f + (sky - f) * k
    img = np.broadcast_to(img, (h, width, 3)).copy()
    for p in rig.panels:
        d_az = np.abs((az - np.radians(p.az) + np.pi) % (2 * np.pi) - np.pi)
        d_el = np.abs(el - np.radians(p.el))
        m = []
        for d, size in ((d_az, p.width), (d_el, p.height)):
            half, soft = np.radians(size) / 2, np.radians(max(size * 0.1, 1.0))
            m.append(np.clip((half - d) / soft, 0, 1))
        img += (m[0] * m[1] * p.strength)[..., None] * np.array(p.color)
    out = np.ones((h, width, 4), np.float32)
    out[..., :3] = img
    return out


def _build_world(name: str, rig: Rig, strength: float, ambient: float) -> bpy.types.World:
    """World = Environment Texture of a generated float image (smooth, bilinear), scaled by Background strength."""
    rad = _radiance(rig, ambient=ambient)
    im = bpy.data.images.new(f"lookdev_{name}", rad.shape[1], rad.shape[0], alpha=False, float_buffer=True)
    im.colorspace_settings.name = "Non-Color"
    im.pixels.foreach_set(rad.ravel())
    im.pack()  # keeps the pixels if the .blend is saved; generated images are otherwise lost
    w = bpy.data.worlds.new(f"lookdev_{name}")
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = strength * rig.strength
    env = nt.nodes.new("ShaderNodeTexEnvironment")
    env.image = im
    env.interpolation = "Linear"
    nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    return w


def size_scale(object_size_m: float) -> dict[str, float]:
    """How a rig should scale for an object of ``object_size_m`` (its largest dimension, meters).

    ``strength``: world strength factor, 1.0 from 1 m up and falling to 0.5 for tiny props (a 0.12 m burger blew out at the
    full strength meant for a 1 m product; it needed about half). ``light_distance_m``: where to put a key light
    (3x the size). ``light_energy``: factor for a light's watts at that distance relative to a 1 m object at 3 m
    (inverse square: energy grows with distance squared), so ``7 W`` becomes about ``0.1 W`` for the burger.
    """
    if not (isinstance(object_size_m, (int, float)) and not isinstance(object_size_m, bool) and object_size_m > 0):
        raise ValueError(f"object_size_m must be a positive number of meters, got {object_size_m!r}")
    strength = float(min(1.0, max(0.5, object_size_m**0.25)))
    return {"strength": strength, "light_distance_m": 3.0 * object_size_m, "light_energy": float(object_size_m**2)}


def studio(scene: bpy.types.Scene, kind: str = "product", strength: float = 1.0, ambient: float = 1.0,
           object_size_m: float | None = None) -> bpy.types.World:
    """Replace `scene.world` with the procedural rig `kind` ('product', 'outdoor_overcast', 'golden_hour').

    `strength` scales everything; `ambient` scales only the gradient, not the panels. Lower it (0.3-0.6) for
    dark glossy finishes: a bright uniform environment adds a milky veil over a clear coat.
    `object_size_m` (largest dimension of the subject) multiplies `strength` by ``size_scale(...)["strength"]``
    so a 0.12 m prop is not overexposed; add key lights with ``size_scale``'s ``light_distance_m`` and ``light_energy``.
    """
    if kind not in RIGS:
        raise ValueError(f"unknown kind {kind!r}; choose from {sorted(RIGS)}")
    if object_size_m is not None:
        strength *= size_scale(object_size_m)["strength"]
    scene.world = _build_world(kind, RIGS[kind], strength, ambient)
    return scene.world
