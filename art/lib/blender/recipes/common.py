"""Shared helpers for the blender-recipes library (Blender 5.3, bpy).

Node-graph shorthands that hide 5.x socket identifiers (the Mix node has
duplicate socket names, so inputs are found by identifier), a preview rig
(studio light, world, Cycles with 2 threads, AgX) and a still renderer.
Every recipe module imports this; it never touches the user's scene unless a
function says so. Run recipes only inside Blender.
"""

from __future__ import annotations

import math
import random
from typing import Any

import bpy
from mathutils import Vector

Node = Any  # bpy node types are stubs in Pyright; keep the alias loose
Socket = Any


def new_material(name: str) -> bpy.types.Material:
    """Fresh material with a node tree holding only a Principled BSDF + output."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True  # deprecated for 6.0 but still the way to get a tree on 5.3
    return mat


def principled(mat: bpy.types.Material) -> Node:
    """The Principled BSDF of a material made by new_material."""
    return mat.node_tree.nodes["Principled BSDF"]


def add(nt: bpy.types.NodeTree, idname: str, x: float = 0, y: float = 0, **props: Any) -> Node:
    """Create a node, set its properties, and place it for readable layouts."""
    n = nt.nodes.new(idname)
    n.location = (x, y)
    for k, v in props.items():
        setattr(n, k, v)
    return n


def inp(node: Node, key: str) -> Socket:
    """Input socket by name or identifier (identifier wins, for Mix nodes)."""
    for s in node.inputs:
        if s.identifier == key:
            return s
    return node.inputs[key]


def out(node: Node, key: str | int = 0) -> Socket:
    """Output socket by name/identifier/index."""
    if isinstance(key, int):
        return node.outputs[key]
    for s in node.outputs:
        if s.identifier == key:
            return s
    return node.outputs[key]


def set_in(node: Node, **values: Any) -> None:
    """Set default values; keys use underscores for spaces (Coat_Weight)."""
    for k, v in values.items():
        inp(node, k.replace("_", " ") if k.replace("_", " ") in node.inputs else k).default_value = v


def link(nt: bpy.types.NodeTree, src: Socket, dst: Socket) -> None:
    """Connect two sockets."""
    nt.links.new(src, dst)


def ramp(
    nt: bpy.types.NodeTree,
    stops: list[tuple[float, tuple[float, float, float, float]]],
    x: float = 0,
    y: float = 0,
    interpolation: str = "LINEAR",
) -> Node:
    """Color ramp with the given (position, rgba) stops."""
    r = add(nt, "ShaderNodeValToRGB", x, y)
    r.color_ramp.interpolation = interpolation
    els = r.color_ramp.elements
    while len(els) > len(stops):
        els.remove(els[-1])
    while len(els) < len(stops):
        els.new(1.0)
    for e, (p, c) in zip(els, stops, strict=True):
        e.position = p
        e.color = c
    return r


def gray(v: float) -> tuple[float, float, float, float]:
    """Linear gray RGBA."""
    return (v, v, v, 1.0)


def hexc(h: str) -> tuple[float, float, float, float]:
    """sRGB hex string like '5a3a22' to linear RGBA (what node colors expect)."""
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c]
    return (lin[0], lin[1], lin[2], 1.0)


def mix_color(nt: bpy.types.NodeTree, a: Socket | tuple[float, ...] | None, b: Socket | tuple[float, ...] | None, fac: Socket | float, blend: str = "MIX", x: float = 0, y: float = 0) -> Node:
    """Mix node in RGBA mode. a/b may be sockets or RGBA tuples; fac a socket or float."""
    m = add(nt, "ShaderNodeMix", x, y, data_type="RGBA", blend_type=blend)
    for key, v in (("A_Color", a), ("B_Color", b)):
        if isinstance(v, tuple):
            inp(m, key).default_value = v
        elif v is not None:
            link(nt, v, inp(m, key))
    if isinstance(fac, float | int):
        inp(m, "Factor_Float").default_value = float(fac)
    else:
        link(nt, fac, inp(m, "Factor_Float"))
    return m


def math_node(nt: bpy.types.NodeTree, op: str, a: Socket | float, b: Socket | float | None = None, x: float = 0, y: float = 0, clamp: bool = False) -> Node:
    """Math node; operands may be sockets or floats."""
    m = add(nt, "ShaderNodeMath", x, y, operation=op, use_clamp=clamp)
    for i, v in enumerate((a, b)):
        if v is None:
            continue
        if isinstance(v, float | int):
            m.inputs[i].default_value = float(v)
        else:
            link(nt, v, m.inputs[i])
    return m


def seed_offset(seed: int) -> Vector:
    """Deterministic 3D offset so different seeds sample different noise."""
    r = random.Random(seed)
    return Vector((r.uniform(0, 100), r.uniform(0, 100), r.uniform(0, 100)))


def coords(nt: bpy.types.NodeTree, seed: int, scale: tuple[float, float, float] = (1, 1, 1), space: str = "Object", scale_m: float = 1.0) -> Socket:
    """Texture coordinate -> Mapping (seed offset, anisotropic scale); returns the vector.

    Recipe frequencies are tuned for a ~1 m object. `scale_m` is the object's
    size in meters: every frequency is multiplied by 1 / scale_m, so a 0.02 m strap
    gets grain 50x finer and reads the same as the 1 m reference.
    """
    if scale_m <= 0:
        raise ValueError("scale_m must be > 0")
    scale = (scale[0] / scale_m, scale[1] / scale_m, scale[2] / scale_m)
    tc = add(nt, "ShaderNodeTexCoord", -1400, 0)
    mp = add(nt, "ShaderNodeMapping", -1200, 0)
    mp.inputs["Location"].default_value = seed_offset(seed)
    mp.inputs["Scale"].default_value = scale
    link(nt, tc.outputs[space], mp.inputs["Vector"])
    return mp.outputs["Vector"]


def edge_mask(nt: bpy.types.NodeTree, radius: float = 0.02, x: float = -800, y: float = -600) -> Socket:
    """Convex-edge mask in Cycles: 1 on beveled edges, 0 on flat faces.

    The shader Bevel node rounds the normal over `radius`; comparing it to the
    true geometry normal (dot, inverted) lights up only the edges. This is the
    standard edge-wear trick; unlike Geometry Pointiness it needs no dense mesh.
    """
    bev = add(nt, "ShaderNodeBevel", x, y)
    bev.inputs["Radius"].default_value = radius
    geo = add(nt, "ShaderNodeNewGeometry", x, y - 200)
    dot = add(nt, "ShaderNodeVectorMath", x + 200, y, operation="DOT_PRODUCT")
    link(nt, bev.outputs["Normal"], dot.inputs[0])
    link(nt, geo.outputs["Normal"], dot.inputs[1])
    inv = math_node(nt, "SUBTRACT", 1.0, out(dot, "Value"), x + 400, y)
    rng = add(nt, "ShaderNodeMapRange", x + 600, y)
    rng.inputs["From Min"].default_value = 0.0
    rng.inputs["From Max"].default_value = 0.05
    link(nt, inv.outputs[0], rng.inputs["Value"])
    rng.clamp = True
    return rng.outputs["Result"]


def bump(nt: bpy.types.NodeTree, height: Socket, strength: float, distance: float = 0.02, normal: Socket | None = None, x: float = -300, y: float = -500) -> Node:
    """Bump node wired from a height socket (optionally chained on another normal)."""
    b = add(nt, "ShaderNodeBump", x, y)
    b.inputs["Strength"].default_value = strength
    b.inputs["Distance"].default_value = distance
    link(nt, height, b.inputs["Height"])
    if normal is not None:
        link(nt, normal, b.inputs["Normal"])
    return b


# ---------------------------------------------------------------- preview rig


def clear_scene() -> None:
    """Remove every object, and purge orphan data, for a clean test scene."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.lights, bpy.data.cameras):
        for d in list(coll):
            coll.remove(d)


def beveled_box(name: str, size: tuple[float, float, float], bevel: float = 0.01, loc: tuple[float, float, float] = (0, 0, 0)) -> bpy.types.Object:
    """Box with a real Bevel modifier (3 segments, angle limit) and smooth shading."""
    bpy.ops.mesh.primitive_cube_add(location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    # transform_apply defaults to location=True too, which would bake `loc` into the mesh
    # and make a later `obj.location = ...` double the offset (hit on 5.3): scale only.
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    m = o.modifiers.new("Bevel", "BEVEL")
    m.width = bevel
    m.segments = 3
    m.limit_method = "ANGLE"
    bpy.ops.object.shade_smooth()
    return o


def studio(world_color: tuple[float, float, float] = (0.05, 0.05, 0.055), key: float = 400.0, cam_loc: tuple[float, float, float] = (3.2, -3.6, 2.2), target: tuple[float, float, float] = (0, 0, 0.3), floor: bool = True) -> None:
    """Three-point-ish preview rig: area key, area rim, dim world, floor, camera."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 24
    sc.cycles.use_denoising = True
    sc.render.threads_mode = "FIXED"
    sc.render.threads = 2
    sc.render.resolution_x, sc.render.resolution_y = 480, 360
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = "AgX"
    w = sc.world or bpy.data.worlds.new("W")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (*world_color, 1)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0
    for nm, loc, e, size, col in (
        ("Key", (3, -3, 4.5), key, 3.0, (1.0, 0.93, 0.85)),
        ("Rim", (-4, 3, 2.5), key * 0.5, 2.0, (0.8, 0.9, 1.0)),
        ("Fill", (-3, -3, 1.5), key * 0.12, 4.0, (1.0, 1.0, 1.0)),
    ):
        ld = bpy.data.lights.new(nm, "AREA")
        ld.energy, ld.size, ld.color = e, size, col
        lo = bpy.data.objects.new(nm, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = loc
        aim(lo, target)
    if floor:
        bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, -0.001))
        fl = bpy.context.active_object
        fm = new_material("floor")
        principled(fm).inputs["Base Color"].default_value = (0.12, 0.12, 0.13, 1)
        principled(fm).inputs["Roughness"].default_value = 0.8
        fl.data.materials.append(fm)
    cd = bpy.data.cameras.new("Cam")
    cd.lens = 50
    co = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(co)
    co.location = cam_loc
    aim(co, target)
    sc.camera = co


def aim(obj: bpy.types.Object, target: tuple[float, float, float]) -> None:
    """Point an object's -Z (lights/camera) at a world position."""
    d = Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def render(path: str) -> None:
    """Render the current scene to a PNG at `path`."""
    sc = bpy.context.scene
    sc.render.filepath = path
    sc.render.image_settings.file_format = "PNG"
    bpy.ops.render.render(write_still=True)


def sphere(loc: tuple[float, float, float] = (0, 0, 0.5), r: float = 0.5, subs: int = 5) -> bpy.types.Object:
    """Smooth UV-less icosphere for material previews."""
    bpy.ops.mesh.primitive_ico_sphere_add(radius=r, subdivisions=subs, location=loc)
    bpy.ops.object.shade_smooth()
    return bpy.context.active_object


def deg(a: float) -> float:
    """Degrees to radians."""
    return math.radians(a)
