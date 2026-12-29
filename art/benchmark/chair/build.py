"""Benchmark: mid-back office task chair (generic, no logos), built from scratch.

Decision: BUILD. `decide.py "office chair"` returned only unrelated hits
(polyhaven office_notepads, painted_wooden_chair_01); no CC0 task chair exists
on the sources it searches (see SKILL_GAPS.md).

References (Wikimedia Commons, never committed; fetched to /tmp/benchmark/chair/refs):
  r1 Ikea MARKUS Swivel Chair (19548745588), CC BY-SA 2.0  (oblique, mesh back, black seat)
  r2 Office chair (4444288246), CC BY-SA 2.0               (detail: fabric seat, alu base)
  r3 Intima Te WM Heart PU Leather Ofice Chair, CC BY-SA 4.0 (near-frontal, proportions)
Calibration (r3, front view): seat width assumed 515 mm spans ~755 px (0.68 mm/px at the
seat plane); chair top-to-caster-bottom is ~1635 px = ~1.1 m. Seat height 450-480 mm,
overall height ~1.0 m are used for the mid-back model (back top at 1000 mm).

Stages (args after `--`): geo (preview renders of high+low), ship (bake, export, QA, final renders).
  nice -n 19 blender --background --factory-startup --python-exit-code 1 \
      --python art/benchmark/chair/build.py -- geo /tmp/benchmark/chair/work

Meters, Z up, chair front toward -Y, floor at z=0.
"""

from __future__ import annotations

import math
import os
import sys
from dataclasses import dataclass, field
from typing import Any

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.path.join(HERE, "..", "..", "lib", "blender")
sys.path.insert(0, LIB)
sys.path.insert(0, os.path.join(HERE, "..", "..", "lib"))

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
# Stage name (geo or ship) and work dir come from the arguments after `--`.
STAGE = argv[0] if argv else "geo"
OUT = argv[1] if len(argv) > 1 else "/tmp/benchmark/chair/work"
os.makedirs(OUT, exist_ok=True)

# --------------------------------------------------------------------------
# Dimensions (m)
# --------------------------------------------------------------------------
# Seat width, depth, cushion thickness and seat-top height above the floor, in meters.
SEAT_W, SEAT_D, SEAT_T, SEAT_TOP = 0.52, 0.47, 0.075, 0.50
SEAT_Y = 0.0
# Backrest recline from vertical.
BACK_TILT = math.radians(9)
# Number of arms on the five-star base.
STARS = 5
# Star-arm length: caster centers sit this far from the chair axis (m).
LEG_R = 0.30


@dataclass
class Part:
    """One mesh part: its object and a material key."""

    ob: Any
    mat: str
    meta: dict[str, Any] = field(default_factory=dict)


def _finish(ob: Any, bevel: float, segs: int, subsurf: int) -> None:
    """Apply a bevel (and optional subsurf) modifier stack into the mesh data."""
    if bevel > 0:
        m = ob.modifiers.new("bev", "BEVEL")
        m.width, m.segments, m.limit_method = bevel, segs, "ANGLE"
        m.angle_limit = math.radians(30)
    if subsurf:
        s = ob.modifiers.new("sub", "SUBSURF")
        s.levels = subsurf
        s.render_levels = subsurf
    if ob.modifiers:
        dg = bpy.context.evaluated_depsgraph_get()
        new = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        old = ob.data
        ob.modifiers.clear()
        ob.data = new
        bpy.data.meshes.remove(old)
    for p in ob.data.polygons:
        p.use_smooth = True


def _new(name: str, bm: Any) -> Any:
    """Turn a bmesh into a linked scene object (frees the bmesh)."""
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def box(name: str, size: tuple[float, float, float], loc: tuple[float, float, float], rot: tuple[float, float, float] = (0, 0, 0)) -> Any:
    """Axis box of `size` centered at `loc`, rotated by euler `rot`."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    ob = _new(name, bm)
    ob.location, ob.rotation_euler = loc, rot
    return ob


def cyl(name: str, r0: float, r1: float, h: float, loc: tuple[float, float, float], verts: int, rot: tuple[float, float, float] = (0, 0, 0)) -> Any:
    """Cone frustum (r0 bottom, r1 top) of height h, centered at `loc`."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r0, radius2=r1, depth=h)
    ob = _new(name, bm)
    ob.location, ob.rotation_euler = loc, rot
    return ob


def beam(name: str, p0: Vector, p1: Vector, w: float, t: float) -> Any:
    """Box of cross-section w x t running from p0 to p1 (w across X-ish, t across the other)."""
    d = p1 - p0
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((w, t, d.length)), verts=bm.verts)
    ob = _new(name, bm)
    ob.location = (p0 + p1) / 2
    ob.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    return ob


def leg(name: str, ang: float, hi: bool) -> Any:
    """Tapered star-base arm: hub end at radius .03, caster end at LEG_R, rising slightly."""
    bm = bmesh.new()
    r0, r1 = 0.03, LEG_R
    prof = ((0.034, 0.058, 0.064), (0.020, 0.040, 0.092))  # (half-width, height, top z) at root/tip
    rings = []
    for i, r in enumerate((r0, r1)):
        hw, h, zt = prof[i]
        rings.append([bm.verts.new((r, s * hw, zt - (0 if k < 2 else h))) for k, s in enumerate((-1, 1, 1, -1))])
    for i in range(4):
        a, b = i, (i + 1) % 4
        bm.faces.new((rings[0][a], rings[0][b], rings[1][b], rings[1][a]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = _new(name, bm)
    ob.rotation_euler = (0, 0, ang)
    ob.data.transform(Matrix.Identity(4))
    return ob


def cob_to_mesh(cob: Any) -> Any:
    """Convert a curve object into a plain mesh object (keeps the name)."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(cob.evaluated_get(dg))
    ob = bpy.data.objects.new(cob.name + "_m", me)
    bpy.context.scene.collection.objects.link(ob)
    bpy.data.objects.remove(cob)
    return ob


def make_materials() -> dict[str, Any]:
    """High-poly procedural materials from the repo recipes."""
    from blender.recipes import leather, metal

    mats: dict[str, Any] = {
        "fabric": leather.make_fabric_material(seed=2, color="262a31", threads_per_unit=700.0, sheen=0.9),
        "mesh": leather.make_fabric_material(seed=5, color="2b2f36", threads_per_unit=320.0, sheen=0.4),
        "chrome": metal.make_metal_material(seed=3, kind="brushed", base="aluminum"),
    }
    for key, rough, col, tint in (("plastic", 0.36, 0.04, (1.0, 1.02, 1.12)), ("nylon", 0.26, 0.012, (1, 1, 1.05)), ("rubber", 0.78, 0.02, (1, 1, 1))):
        m = bpy.data.materials.new(f"chair_{key}")
        nt = m.node_tree
        assert nt is not None
        b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
        b.inputs["Base Color"].default_value = (col * tint[0], col * tint[1], col * tint[2], 1)
        b.inputs["Roughness"].default_value = rough
        if key == "plastic":
            b.inputs["Coat Weight"].default_value = 0.25
            b.inputs["Coat Roughness"].default_value = 0.2
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 900.0
        noise.inputs["Detail"].default_value = 6.0
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.12 if key != "nylon" else 0.03
        bump.inputs["Distance"].default_value = 0.002
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
        mats[key] = m
    # Perforated mesh: a hole lattice drives bump (baked into the normal map), albedo and roughness
    m = mats["mesh"] = bpy.data.materials.new("chair_mesh")
    nt = m.node_tree
    assert nt is not None
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature, vor.distance = "F1", "EUCLIDEAN"
    vor.inputs["Scale"].default_value = 105.0
    vor.inputs["Randomness"].default_value = 0.0
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
    cr = nt.nodes.new("ShaderNodeMapRange")
    cr.inputs["From Min"].default_value, cr.inputs["From Max"].default_value = 0.30, 0.46
    nt.links.new(vor.outputs["Distance"], cr.inputs["Value"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 1.0, 0.004
    nt.links.new(cr.outputs["Result"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (0.002, 0.002, 0.003, 1)
    mix.inputs["B"].default_value = (0.10, 0.105, 0.115, 1)
    nt.links.new(cr.outputs["Result"], mix.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.65
    b.inputs["Sheen Weight"].default_value = 0.6
    return mats


def build_chair(hi: bool) -> list[Part]:
    """All chair parts. `hi` = high-poly (bevels, subsurf, round verts) else low-poly."""
    V = 24 if hi else 14  # cylinder sides
    P: list[Part] = []

    def add(ob: Any, mat: str, bevel: float = 0.0, segs: int = 3, sub: int = 0) -> None:
        _finish(ob, bevel if hi else (bevel if bevel > 0.01 else 0.0), segs if hi else 1, sub if hi else 0)
        P.append(Part(ob, mat))

    # Star base and casters
    for k in range(STARS):
        ang = math.radians(90 + 72 * k)
        c, s = math.cos(ang), math.sin(ang)
        add(leg(f"leg{k}", ang, hi), "nylon", 0.006)
        tip = Vector((c * LEG_R, s * LEG_R, 0.0))
        add(cyl(f"fork{k}", 0.023, 0.02, 0.07, (tip.x, tip.y, 0.067), V), "nylon", 0.003)
        for j, off in enumerate((-0.0125, 0.0125)):
            # wheel axis tangent to the circle around the chair axis
            tx, ty = -s, c
            loc = (tip.x + tx * off + c * 0.006, tip.y + ty * off + s * 0.006, 0.026)
            w = cyl(f"wheel{k}_{j}", 0.026, 0.026, 0.021, loc, V + 4, (math.pi / 2, 0, ang))
            add(w, "rubber", 0.003)
        ax = cyl(f"axle{k}", 0.006, 0.006, 0.056, (tip.x + c * 0.006, tip.y + s * 0.006, 0.026), 8, (math.pi / 2, 0, ang))
        add(ax, "chrome")
    add(cyl("hub", 0.062, 0.05, 0.05, (0, 0, 0.088), V + 4), "nylon", 0.008)
    # Gas-lift column: chrome piston inside a black bellows cover
    add(cyl("piston", 0.022, 0.022, 0.2, (0, 0, 0.28), V), "chrome")
    add(cyl("cover_lo", 0.036, 0.03, 0.12, (0, 0, 0.2), V), "nylon", 0.003)
    add(cyl("cover_hi", 0.03, 0.026, 0.06, (0, 0, 0.275), V), "nylon", 0.002)
    # Mechanism under the seat
    add(box("mech", (0.30, 0.27, 0.07), (0, 0.03, 0.39)), "plastic", 0.012, 3)
    add(cyl("mech_cap", 0.05, 0.05, 0.03, (0, 0.0, 0.355), V + 4), "nylon", 0.004)
    # Lever and knob
    add(beam("lever", Vector((0.12, -0.03, 0.375)), Vector((0.2, -0.12, 0.35)), 0.012, 0.006), "plastic", 0.002)
    add(cyl("knob", 0.012, 0.014, 0.03, (0.07, 0.03, 0.335), V, (0, 0, 0)), "plastic", 0.003)
    # Seat: padded cushion on a plastic pan
    add(box("pan", (SEAT_W - 0.03, SEAT_D - 0.03, 0.02), (0, SEAT_Y, SEAT_TOP - SEAT_T - 0.002)), "plastic", 0.006)
    add(box("cushion", (SEAT_W, SEAT_D, SEAT_T), (0, SEAT_Y, SEAT_TOP - SEAT_T / 2)), "fabric", 0.034, 4, 1)
    seat = P[-1].ob
    if not hi:  # the low cushion needs interior cuts so the waterfall follows the high-poly surface
        bm = bmesh.new()
        bm.from_mesh(seat.data)
        bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 0.12], cuts=5, use_grid_fill=True)
        bm.to_mesh(seat.data)
        bm.free()
    for v in seat.data.vertices:  # waterfall front edge: roll the front 12 cm down
        d = (SEAT_Y - 0.115) - (v.co.y + SEAT_Y)
        if d > 0:
            v.co.z -= 0.05 * (d / 0.12) ** 1.6
    # Back: post, plastic frame, mesh panel, lumbar bar
    pivot = Vector((0, 0.17, SEAT_TOP - 0.07))
    top = Vector((0, 0.17 + 0.20 * math.sin(BACK_TILT) + 0.04, 0.58))
    add(beam("post_lo", Vector((0, 0.07, 0.385)), pivot + Vector((0, 0.06, 0.0)), 0.07, 0.025), "plastic", 0.006)
    add(beam("post", pivot + Vector((0, 0.06, 0.0)), top, 0.065, 0.024), "plastic", 0.008)
    # Contoured back: a grid shaped by a waist/shoulder width profile, bowed toward the sitter,
    # split into a rounded plastic frame (border cells) and a perforated mesh panel (inner cells).
    fh, z0 = 0.48, 0.50
    tilt = Matrix.Rotation(-BACK_TILT, 4, "X")
    base = Vector((0, top.y, z0))
    nx, ny = 24, 30
    bm_f, bm_m = bmesh.new(), bmesh.new()

    def hw(t: float) -> float:
        w = 0.205 - 0.045 * t * t - 0.012 * math.exp(-(((t - 0.15) / 0.12) ** 2))
        return w

    def pos(i: int, j: int) -> Vector:
        u, t = -1 + 2 * i / nx, j / ny
        t *= 1 - 0.09 * abs(u) ** 4 * t ** 6  # arch the top edge: rounds the upper corners
        y = -0.03 * u * u + 0.012 * math.sin(math.pi * t * 1.2)  # concave toward sitter + lumbar S
        return base_m @ Vector((u * hw(t), y, t * fh))

    base_m = Matrix.Translation(base) @ tilt
    grid = [[pos(i, j) for j in range(ny + 1)] for i in range(nx + 1)]
    vf = {}
    vm = {}
    for i in range(nx):
        for j in range(ny):
            border = i < 2 or i >= nx - 2 or j < 2 or j >= ny - 3
            bm, cache = (bm_f, vf) if border else (bm_m, vm)
            quad = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            vs = [cache.setdefault(q, bm.verts.new(grid[q[0]][q[1]])) for q in quad]
            bm.faces.new(vs)
    for bm, th in ((bm_f, -0.026), (bm_m, -0.005)):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=th)
    add(_new("back_frame", bm_f), "plastic", 0.005, 2, 1)
    add(_new("back_mesh", bm_m), "mesh", 0.0)
    # Armrests: curved thin tubes from the mechanism up to a padded top
    for sx in (-1, 1):
        x = sx * 0.265
        pts = [(sx * 0.09, 0.03, 0.385), (sx * 0.20, 0.03, 0.39), (x, 0.03, 0.42), (x, 0.03, 0.56), (x, 0.03, 0.645)]
        cu = bpy.data.curves.new(f"arm_{sx}", "CURVE")
        cu.dimensions = "3D"
        cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = 0.011, (3 if hi else 1), True
        sp = cu.splines.new("NURBS")
        sp.points.add(len(pts) - 1)
        for p, c in zip(sp.points, pts, strict=True):
            p.co = (*c, 1.0)
        sp.order_u, sp.use_endpoint_u, sp.resolution_u = 4, True, 12 if hi else 5
        cob = bpy.data.objects.new(f"arm_{sx}", cu)
        bpy.context.scene.collection.objects.link(cob)
        add(cob_to_mesh(cob), "plastic")
        add(box(f"arm_pad_{sx}", (0.09, 0.25, 0.032), (sx * 0.275, 0.01, 0.66)), "plastic", 0.014, 3, 1)
    return P


def join_low(parts: list[Part], name: str) -> Any:
    """Join parts into one object with one slot (low-poly bake target)."""
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.ob.select_set(True)
    bpy.context.view_layer.objects.active = parts[0].ob
    with bpy.context.temp_override(active_object=parts[0].ob, selected_editable_objects=[p.ob for p in parts], selected_objects=[p.ob for p in parts]):
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.materials.clear()
    return ob


def assign_high(parts: list[Part], mats: dict[str, Any]) -> list[Any]:
    """Give each high-poly part its material (one slot per part)."""
    for p in parts:
        p.ob.data.materials.clear()
        p.ob.data.materials.append(mats[p.mat])
    return [p.ob for p in parts]


def tri_count(obs: list[Any]) -> int:
    """Triangle count of evaluated meshes."""
    return sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in obs)


def main() -> None:
    """Build the high and low chair, bake, export and write the stats JSON."""
    import json

    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = make_materials()
    hi_parts = build_chair(True)
    highs = assign_high(hi_parts, mats)
    lo_parts = build_chair(False)
    for p in lo_parts:
        p.ob.location.x += 0.0
    low = join_low(lo_parts, "chair_low")
    # Pivot at floor center already (origin at world origin)
    stats = {"high_tris": tri_count(highs), "low_tris": tri_count([low]), "dims": [round(v, 3) for v in low.dimensions]}
    print("CHAIR_STATS", json.dumps(stats))
    from stages import run_stage  # noqa: PLC0415

    run_stage(STAGE, highs, low, mats, OUT)


if __name__ == "__main__":
    sys.path.insert(0, HERE)
    main()
