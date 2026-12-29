"""Shader-node and mesh helpers shared by organic.py (Blender 5.3 bpy).

Small, typed wrappers so material code reads like a recipe: ``mix``, ``ramp``,
``noise_tex``, ``bump`` and friends all take and return plain output sockets.
Also holds the bmesh helpers (box UVs, float tint layers, mesh creation) so
every generator produces a mesh with a real ``UVMap`` layer.

Verified on Blender 5.3.0: ShaderNodeMix is used for color mixing (inputs 6/7,
output 2 for RGBA); Material.use_nodes still works (deprecation warning only).
"""

from __future__ import annotations

import math
import random

import bmesh
import bpy
from mathutils import Vector

Sock = bpy.types.NodeSocket  # shorthand for annotations
Color3 = tuple[float, float, float]


def node(nt: bpy.types.NodeTree, idname: str, **props: object) -> bpy.types.Node:
    """Create a node and set the given properties."""
    n = nt.nodes.new(idname)
    for k, v in props.items():
        setattr(n, k, v)
    return n


def feed(nt: bpy.types.NodeTree, sock: Sock, val: object) -> None:
    """Link an output socket into ``sock``, or set a plain default value."""
    if isinstance(val, Sock):
        nt.links.new(val, sock)
    elif isinstance(val, tuple) and len(val) == 3:
        sock.default_value = (*val, 1.0)
    else:
        sock.default_value = val


def mix(nt: bpy.types.NodeTree, fac: object, a: object, b: object, blend: str = "MIX") -> Sock:
    """RGBA Mix node; returns the Result color socket."""
    n = node(nt, "ShaderNodeMix", data_type="RGBA", blend_type=blend)
    feed(nt, n.inputs[0], fac)
    feed(nt, n.inputs[6], a)
    feed(nt, n.inputs[7], b)
    return n.outputs[2]


def ramp(nt: bpy.types.NodeTree, fac: object, stops: list[tuple[float, Color3]]) -> Sock:
    """Color ramp from ``(position, linear rgb)`` stops; returns Color."""
    n = node(nt, "ShaderNodeValToRGB")
    cr = n.color_ramp
    while len(cr.elements) < len(stops):
        cr.elements.new(0.5)
    for el, (p, c) in zip(cr.elements, stops, strict=True):
        el.position = p
        el.color = (*c, 1.0)
    feed(nt, n.inputs["Fac"], fac)
    return n.outputs["Color"]


def map_range(nt: bpy.types.NodeTree, val: object, a: float, b: float, c: float = 0.0, d: float = 1.0) -> Sock:
    """Clamped smoothstep Map Range; returns Result."""
    n = node(nt, "ShaderNodeMapRange", interpolation_type="SMOOTHSTEP", clamp=True)
    feed(nt, n.inputs["Value"], val)
    n.inputs["From Min"].default_value = a
    n.inputs["From Max"].default_value = b
    n.inputs["To Min"].default_value = c
    n.inputs["To Max"].default_value = d
    return n.outputs["Result"]


def math_node(nt: bpy.types.NodeTree, op: str, a: object, b: object | None = None, clamp: bool = False) -> Sock:
    """Scalar Math node (ADD, MULTIPLY, SUBTRACT, ...)."""
    n = node(nt, "ShaderNodeMath", operation=op, use_clamp=clamp)
    feed(nt, n.inputs[0], a)
    if b is not None:
        feed(nt, n.inputs[1], b)
    return n.outputs[0]


def noise_tex(nt: bpy.types.NodeTree, vec: Sock, scale: float, detail: float = 4.0, kind: str = "FBM", **inp: float) -> Sock:
    """Noise Texture Fac; extra inputs by name (Roughness, Distortion, ...)."""
    n = node(nt, "ShaderNodeTexNoise", noise_type=kind)
    nt.links.new(vec, n.inputs["Vector"])
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = detail
    for k, v in inp.items():
        n.inputs[k.replace("_", " ")].default_value = v
    return n.outputs["Fac"]


def voronoi(nt: bpy.types.NodeTree, vec: Sock, scale: float, feature: str = "F1", out: str = "Distance") -> Sock:
    """Voronoi texture output (Distance, Color or Position)."""
    n = node(nt, "ShaderNodeTexVoronoi", feature=feature)
    nt.links.new(vec, n.inputs["Vector"])
    n.inputs["Scale"].default_value = scale
    return n.outputs[out]


def scaled(nt: bpy.types.NodeTree, vec: Sock, sx: float, sy: float, sz: float) -> Sock:
    """Vector * (sx, sy, sz) through a Mapping node (anisotropic streaks)."""
    n = node(nt, "ShaderNodeMapping")
    nt.links.new(vec, n.inputs["Vector"])
    n.inputs["Scale"].default_value = (sx, sy, sz)
    return n.outputs["Vector"]


def new_material(name: str) -> tuple[bpy.types.Material, bpy.types.NodeTree, bpy.types.Node]:
    """Material with its default Principled BSDF."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    return m, nt, bsdf


def bump(nt: bpy.types.NodeTree, height: Sock, bsdf: bpy.types.Node, strength: float, dist: float = 0.02) -> None:
    """Bump node from a height field into the BSDF Normal."""
    b = node(nt, "ShaderNodeBump")
    b.inputs["Strength"].default_value = strength
    b.inputs["Distance"].default_value = dist
    nt.links.new(height, b.inputs["Height"])
    nt.links.new(b.outputs["Normal"], bsdf.inputs["Normal"])


def bump_normal(nt: bpy.types.NodeTree, height: Sock, strength: float, dist: float = 0.02) -> Sock:
    """Bump node returning its Normal socket (for chaining or mix shaders)."""
    b = node(nt, "ShaderNodeBump")
    b.inputs["Strength"].default_value = strength
    b.inputs["Distance"].default_value = dist
    nt.links.new(height, b.inputs["Height"])
    return b.outputs["Normal"]


# ---------------------------------------------------------------------------
# Mesh helpers
# ---------------------------------------------------------------------------


def box_uv(bm: bmesh.types.BMesh, texel_m: float = 1.0) -> None:
    """Box-project a UV layer named ``UVMap`` (dominant face axis), in meters.

    5.3 names the default bmesh layer ``Float2``; create ``UVMap`` explicitly
    and only once (per-face ``.new`` creates thousands of layers).
    """
    layer = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        i, j = [(1, 2), (0, 2), (0, 1)][ax]
        for lp in f.loops:
            p = lp.vert.co
            lp[layer].uv = (p[i] / texel_m, p[j] / texel_m)


def set_tint(bm: bmesh.types.BMesh, faces: list[bmesh.types.BMFace], rgb: Color3) -> None:
    """Write a constant float-color ``tint`` to the corners of ``faces``."""
    layer = bm.loops.layers.float_color.get("tint") or bm.loops.layers.float_color.new("tint")
    for f in faces:
        for lp in f.loops:
            lp[layer] = (*rgb, 1.0)


def bm_to_object(bm: bmesh.types.BMesh, name: str, mats: list[bpy.types.Material], smooth: bool = True, sharp_deg: float | None = 50.0) -> bpy.types.Object:
    """Finish a bmesh into a linked Object (frees the bmesh)."""
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    if smooth:
        me.shade_smooth()
        if sharp_deg is not None:
            me.set_sharp_from_angle(angle=math.radians(sharp_deg))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def tri_count(ob: bpy.types.Object) -> int:
    """Triangle count of an object's mesh (n-gons counted by fan)."""
    me = ob.data
    me.calc_loop_triangles()
    return len(me.loop_triangles)


def rand_unit(rng: random.Random) -> Vector:
    """Uniform random unit vector."""
    z = rng.uniform(-1, 1)
    a = rng.uniform(0, math.tau)
    r = math.sqrt(1 - z * z)
    return Vector((r * math.cos(a), r * math.sin(a), z))
