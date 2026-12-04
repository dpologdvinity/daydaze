"""Recipe: photographic lighting, lens and color management (Blender 5.3).

Key ideas the experts repeat: light from big soft sources (area size ~ subject
size) at 45 degrees with a cooler rim; keep exposure in physical-ish units and
fix it with Exposure, not by blasting light strength; use AgX (not Standard) so
highlights roll off; shoot a longer lens (70-100 mm) with real f-stop DOF
focused on a Focus Object; add a restrained Glare only on top.
"""

from __future__ import annotations

import bpy
from mathutils import Vector

from . import common as c

STYLES = ("softbox", "overcast", "golden_hour")


def setup_lighting(style: str = "softbox", target: tuple[float, float, float] = (0, 0, 0.4), scale: float = 1.0) -> list[bpy.types.Object]:
    """Add lights (and set the world) for a style; returns the created lights.
    `scale` multiplies sizes/distances for bigger subjects."""
    if style not in STYLES:
        raise ValueError(f"style must be one of {STYLES}")
    sc = bpy.context.scene
    world = sc.world or bpy.data.worlds.new("W")
    sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    made: list[bpy.types.Object] = []

    def area(nm: str, loc: tuple[float, float, float], watts: float, size: float, col: tuple[float, float, float]) -> None:
        ld = bpy.data.lights.new(nm, "AREA")
        ld.energy, ld.size, ld.color = watts * scale**2, size * scale, col
        o = bpy.data.objects.new(nm, ld)
        bpy.context.collection.objects.link(o)
        o.location = Vector(loc) * scale
        c.aim(o, target)
        made.append(o)

    if style == "softbox":
        bg.inputs["Color"].default_value, bg.inputs["Strength"].default_value = (0.04, 0.04, 0.045, 1), 1.0
        area("Key", (2.5, -3, 3), 600, 2.5, (1.0, 0.95, 0.9))
        area("Rim", (-3, 2.5, 2.5), 400, 1.5, (0.75, 0.88, 1.0))
        area("Fill", (-3, -3, 1.0), 80, 4.0, (1, 1, 1))
    elif style == "overcast":
        bg.inputs["Color"].default_value, bg.inputs["Strength"].default_value = (0.62, 0.68, 0.75, 1), 1.2
        area("Sky", (0, 0, 6), 900, 8.0, (0.9, 0.95, 1.0))
    else:  # golden_hour: low warm sun + blue sky fill
        bg.inputs["Color"].default_value, bg.inputs["Strength"].default_value = (0.25, 0.4, 0.7, 1), 0.7
        sun = bpy.data.lights.new("Sun", "SUN")
        sun.energy, sun.angle, sun.color = 4.0, 0.03, (1.0, 0.62, 0.32)
        so = bpy.data.objects.new("Sun", sun)
        bpy.context.collection.objects.link(so)
        so.location = Vector((5, -5, 2.2)) * scale
        c.aim(so, target)
        made.append(so)
    return made


def setup_camera(focus: bpy.types.Object | None = None, loc: tuple[float, float, float] = (3.0, -4.5, 1.6), target: tuple[float, float, float] = (0, 0, 0.4), focal: float = 85.0, fstop: float = 2.8) -> bpy.types.Object:
    """Full-frame camera with real depth of field; returns the camera object."""
    cd = bpy.data.cameras.new("PhotoCam")
    cd.sensor_width, cd.lens = 36.0, focal
    cd.dof.use_dof = True
    cd.dof.aperture_fstop = fstop
    co = bpy.data.objects.new("PhotoCam", cd)
    bpy.context.collection.objects.link(co)
    co.location = loc
    c.aim(co, target)
    if focus is not None:
        cd.dof.focus_object = focus
    else:
        cd.dof.focus_distance = (Vector(target) - Vector(loc)).length
    bpy.context.scene.camera = co
    return co


def setup_color(look: str = "AgX - Medium High Contrast", exposure: float = 0.0, glare: float = 0.0) -> None:
    """AgX view transform + look + exposure; optional restrained bloom via the compositor.

    On 5.3 the looks are named 'AgX - Punchy' etc. (not bare 'Punchy'); a bad
    name raises TypeError listing the valid ones. `glare` > 0 adds a Glare node
    (type Bloom) whose parameters are *input sockets* in 5.x, not properties."""
    sc = bpy.context.scene
    vs = sc.view_settings
    vs.view_transform = "AgX"
    vs.look = look
    vs.exposure = exposure
    if glare > 0:
        g = sc.compositing_node_group or bpy.data.node_groups.new("Comp", "CompositorNodeTree")
        sc.compositing_node_group = g
        g.nodes.clear()
        rl = g.nodes.new("CompositorNodeRLayers")
        gl = g.nodes.new("CompositorNodeGlare")
        gl.inputs["Type"].default_value = "Bloom"
        gl.inputs["Strength"].default_value = glare
        gl.inputs["Size"].default_value = 0.6
        g.links.new(rl.outputs["Image"], gl.inputs["Image"])
        # Compositor output: a Group Output interface socket named Image (5.x).
        if "Image" not in [i.name for i in g.interface.items_tree]:
            g.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        go = g.nodes.new("NodeGroupOutput")
        g.links.new(gl.outputs["Image"], go.inputs["Image"])
