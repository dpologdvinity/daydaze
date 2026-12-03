"""Recipe: organic forms from a low-poly cage + subdivision (Blender 5.3).

Expert workflow in code: keep the cage coarse and quad-dominant (<600 verts),
shape it with a profile curve and sin() ribs (what Mirror + proportional
editing do by hand), Subsurf level 2 (render 3) for the smooth surface, add a
low-frequency Displace for imperfection (never perfectly symmetric), then
shade smooth. `build_gourd` makes a ribbed pumpkin/gourd as the reference form.
"""

from __future__ import annotations

import math
import random

import bmesh
import bpy


def build_gourd(seed: int = 1, ribs: int = 10, rib_depth: float = 0.08, radius: float = 0.5, squash: float = 0.8) -> bpy.types.Object:
    """Ribbed gourd with a stem: UV-sphere cage -> radial profile * ribs * noise, Subsurf 2.

    Raises ValueError for ribs < 3. Returns an object whose cage is ~300 verts."""
    if ribs < 3:
        raise ValueError("ribs must be >= 3")
    rnd = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=ribs * 4, v_segments=14, radius=1.0)
    phase = rnd.uniform(0, math.tau)
    wob = [rnd.uniform(-1, 1) for _ in range(4)]
    for v in bm.verts:
        th = math.atan2(v.co.y, v.co.x)
        z = v.co.z  # -1..1
        ribk = 1.0 + rib_depth * math.cos(ribs * th + phase) * (1 - abs(z) ** 3)
        # pinch the poles into a dimple at the top and a small bottom button
        dimple = 1.0 - 0.18 * max(0.0, z - 0.7) / 0.3 if z > 0 else 1.0 - 0.1 * max(0.0, -z - 0.8) / 0.2
        low = 1.0 + 0.04 * (wob[0] * math.cos(th) + wob[1] * math.sin(th) + wob[2] * z + wob[3] * math.cos(2 * th))
        s = radius * ribk * low
        v.co.x, v.co.y = v.co.x * s, v.co.y * s
        v.co.z = z * radius * squash * dimple
    me = bpy.data.meshes.new("gourd")
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("gourd", me)
    bpy.context.collection.objects.link(o)
    sub = o.modifiers.new("Subsurf", "SUBSURF")
    sub.levels, sub.render_levels = 2, 3
    for p in me.polygons:
        p.use_smooth = True
    # stem: bent tapered cylinder, joined as a second object
    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.07, radius2=0.045, depth=0.22, location=(0.02, 0, radius * squash * 0.95 + 0.07), rotation=(0.0, 0.25, 0.0))
    st = bpy.context.active_object
    st.name = "gourd_stem"
    st.parent = o
    bpy.ops.object.shade_smooth()
    return o
