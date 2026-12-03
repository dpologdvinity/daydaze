"""Parametric hard-surface parts (Blender 5.3, bmesh + data API, no bpy.ops).

Every builder bakes its placement into the mesh (object transform stays
identity), links one new object to the active scene collection and returns it.
Lengths are meters; points are (x, y, z) tuples.

    beam(p0, p1, (w, h))               rectangular bar between two points
    tapered_beam(p0, p1, s0, s1)       bar whose section changes (star-base legs)
    frustum(p0, p1, r0, r1)            cone/cylinder between two points with two radii
    cylinder_between(p0, p1, r)        round bar between two points (axles, tubes)
    bevelled_box(size, bevel)          box with real rounded edges
    torus_ring(major, minor)           ring (bezels, o-rings, caster tires)
    extrude_polygon(points, depth, b)  2D outline (XY) extruded along +Z
    mirror_x(obj)                      append the X mirror of the mesh (symmetric parts)
    superellipse(center, hw, hh)       closed section loop (round to boxy) for loft
    loft(sections)                     skin between cross-section loops (shoe, bottle, fuselage)

Run inside Blender only. Self-test: art/lib/blender/test_parts.py.
"""

from __future__ import annotations

import math
from collections.abc import Sequence

import bmesh
import bpy
from mathutils import Matrix, Vector

Vec3 = tuple[float, float, float]
Vec2 = tuple[float, float]


def _finish(name: str, bm: bmesh.types.BMesh, smooth: bool = False) -> bpy.types.Object:
    """Write `bm` into a new mesh object in the active collection and free it."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = smooth
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _between(p0: Vec3, p1: Vec3) -> tuple[Matrix, float]:
    """Matrix taking the local Z axis (centered) onto the segment p0 -> p1, and its length."""
    a, b = Vector(p0), Vector(p1)
    d = b - a
    length = d.length
    if length < 1e-9:
        raise ValueError("p0 and p1 coincide")
    rot = Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4()
    return Matrix.Translation((a + b) / 2) @ rot, length


def tapered_beam(p0: Vec3, p1: Vec3, section0: Vec2, section1: Vec2, name: str = "tapered_beam") -> bpy.types.Object:
    """Rectangular bar from p0 to p1; `section0`/`section1` are (width, height) at each end."""
    mat, length = _between(p0, p1)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        sx, sy = section0 if v.co.z < 0 else section1
        v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * length))
    bmesh.ops.transform(bm, matrix=mat, verts=bm.verts[:])
    return _finish(name, bm)


def beam(p0: Vec3, p1: Vec3, section: Vec2 = (0.02, 0.02), name: str = "beam") -> bpy.types.Object:
    """Constant-section rectangular bar between two points."""
    return tapered_beam(p0, p1, section, section, name)


def frustum(p0: Vec3, p1: Vec3, r0: float, r1: float, segments: int = 24, name: str = "frustum") -> bpy.types.Object:
    """Capped cone with radius `r0` at p0 and `r1` at p1 (either may be 0 for a point)."""
    mat, length = _between(p0, p1)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segments, radius1=r0, radius2=r1, depth=length)
    bmesh.ops.transform(bm, matrix=mat, verts=bm.verts[:])
    return _finish(name, bm, smooth=True)


def cylinder_between(p0: Vec3, p1: Vec3, radius: float, segments: int = 24, name: str = "cylinder") -> bpy.types.Object:
    """Round bar of constant radius between two points."""
    return frustum(p0, p1, radius, radius, segments, name)


def bevelled_box(size: Vec3, bevel: float = 0.005, segments: int = 3, loc: Vec3 = (0, 0, 0), name: str = "box") -> bpy.types.Object:
    """Box of `size` centered on `loc` with all edges rounded by `bevel` (real geometry)."""
    if bevel * 2 >= min(size):
        raise ValueError("bevel must be under half the smallest side")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])) + Vector(loc)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=segments, affect="EDGES")
    return _finish(name, bm, smooth=True)


def torus_ring(major: float, minor: float, major_segments: int = 48, minor_segments: int = 12,
               loc: Vec3 = (0, 0, 0), name: str = "ring") -> bpy.types.Object:
    """Torus lying in the XY plane (axis Z), tube radius `minor`, ring radius `major`."""
    if minor >= major:
        raise ValueError("minor radius must be below the major radius")
    bm = bmesh.new()
    rings: list[list[bmesh.types.BMVert]] = []
    for i in range(major_segments):
        a = 2 * math.pi * i / major_segments
        ring = []
        for j in range(minor_segments):
            b = 2 * math.pi * j / minor_segments
            r = major + minor * math.cos(b)
            ring.append(bm.verts.new((r * math.cos(a) + loc[0], r * math.sin(a) + loc[1], minor * math.sin(b) + loc[2])))
        rings.append(ring)
    for i in range(major_segments):
        r0, r1 = rings[i], rings[(i + 1) % major_segments]
        for j in range(minor_segments):
            k = (j + 1) % minor_segments
            bm.faces.new((r0[j], r1[j], r1[k], r0[k]))
    return _finish(name, bm, smooth=True)


def extrude_polygon(points: Sequence[Vec2], depth: float, bevel: float = 0.0, name: str = "extrusion") -> bpy.types.Object:
    """Fill the XY outline `points` and extrude it from z=0 to z=`depth`; optional edge bevel."""
    if len(points) < 3:
        raise ValueError("need at least 3 points")
    pts = list(points)
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1], strict=True))
    if area < 0:  # keep the outline counter-clockwise so the face points up
        pts.reverse()
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new((x, y, 0.0)) for x, y in pts])
    res = bmesh.ops.extrude_face_region(bm, geom=[face])
    top = [e for e in res["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, 0, depth), verts=top)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES")
    return _finish(name, bm)


def mirror_x(obj: bpy.types.Object, merge_dist: float = 1e-5) -> bpy.types.Object:
    """Append the X mirror of `obj`'s mesh to itself (verts on x=0 merge); returns `obj`."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.mirror(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], axis="X", merge_dist=merge_dist)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return obj


def superellipse(center: Vec3, half_w: float, half_h: float, n: int = 24, power: float = 2.0) -> list[Vec3]:
    """Closed loop of `n` points in the XZ plane (stations run along Y) around `center`.

    `power` 2 is an ellipse, higher is boxier (4 = soft rectangle, a shoe toe box or bottle shoulder).
    """
    if n < 3 or power <= 0:
        raise ValueError("need n >= 3 and power > 0")
    pts: list[Vec3] = []
    for i in range(n):
        a = 2 * math.pi * i / n
        ca, sa = math.cos(a), math.sin(a)
        x = half_w * math.copysign(abs(ca) ** (2 / power), ca)
        z = half_h * math.copysign(abs(sa) ** (2 / power), sa)
        pts.append((center[0] + x, center[1], center[2] + z))
    return pts


def loft(sections: Sequence[Sequence[Vec3]], cap: bool = True, name: str = "loft") -> bpy.types.Object:
    """Skin quads between consecutive closed cross-section loops (all with the same point count).

    Build the sections from a side-profile table (height and width per station), e.g. with
    `superellipse`. `cap` closes both ends with an n-gon. Smooth shaded.
    """
    if len(sections) < 2:
        raise ValueError("need at least 2 sections")
    n = len(sections[0])
    if n < 3 or any(len(sec) != n for sec in sections):
        raise ValueError("every section needs the same number of points (>= 3)")
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in sec] for sec in sections]
    for r0, r1 in zip(rings, rings[1:], strict=False):
        for j in range(n):
            k = (j + 1) % n
            bm.faces.new((r0[j], r0[k], r1[k], r1[j]))
    if cap:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    return _finish(name, bm, smooth=True)
