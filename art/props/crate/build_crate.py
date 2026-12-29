"""Hero prop drill: a wooden crate with riveted metal bands, built twice.

High-poly (~hundreds of thousands of triangles): bevelled planks with real gaps
and displaced dents, corner posts, a dark core visible through the gaps, two
riveted bands, nails; procedural materials with plank grain, chipped paint
(wood shows through) and chipped black paint on bare steel.
Low-poly (~500 triangles): a chamfered box plus four band strips per band.

Then runs the shared pipeline (art/lib/blender): bake -> glTF export ->
optimize -> studio renders, so every detail on the low mesh comes from maps.

  nice -n 19 blender --background --factory-startup --python-exit-code 1 \
      --python art/props/crate/build_crate.py -- /tmp/bake-test/crate 1024

Dimensions in meters; Blender Z-up, crate sits on z=0 (exports Y-up).
"""

from __future__ import annotations

import math
import os
import random
import subprocess
import sys
from typing import Any

import bmesh
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.path.join(HERE, "..", "..", "lib", "blender")
sys.path.insert(0, LIB)

from bake_pipeline import bake_high_to_low
from export_pipeline import export_glb, make_lod_and_instances
from render_rig import compare_sheet, studio_render, turntable_contact_sheet

REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/bake-test/crate"
SIZE = int(argv[1]) if len(argv) > 1 else 1024
os.makedirs(OUT, exist_ok=True)
random.seed(7)

W, D, H = 0.9, 0.6, 0.6  # outer x, y, z
T = 0.018  # plank thickness
GAP = 0.005  # visible gap between stacked planks (the dark core shows through)
CELL = 0.010  # high-poly target edge length
BAND_T, BAND_H = 0.006, 0.05  # metal band thickness and height
BAND_Z = (0.14, 0.46)  # z of the two bands' centers


# --------------------------------------------------------------------------
# Procedural materials (high-poly only; the game gets baked maps)
# --------------------------------------------------------------------------
def _node(nt: Any, kind: str, **inputs: Any) -> Any:
    """Add a shader node of kind with default input values from inputs."""
    n = nt.nodes.new(kind)
    for k, v in inputs.items():
        n.inputs[k].default_value = v
    return n


def _chip_mask(nt: Any, scale: float, bias: float) -> Any:
    """Float node output: 1 where paint survives, 0 where it chipped (edges and noise)."""
    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = _node(nt, "ShaderNodeTexNoise", Scale=scale, Detail=10.0, Roughness=0.7)
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    edge = _node(nt, "ShaderNodeMath")
    edge.operation = "SUBTRACT"
    nt.links.new(geo.outputs["Pointiness"], edge.inputs[0])
    edge.inputs[1].default_value = 0.5
    edge.use_clamp = True
    edge_w = _node(nt, "ShaderNodeMath")
    edge_w.operation = "MULTIPLY"
    nt.links.new(edge.outputs["Value"], edge_w.inputs[0])
    edge_w.inputs[1].default_value = 6.0
    sub = _node(nt, "ShaderNodeMath")
    sub.operation = "SUBTRACT"
    nt.links.new(noise.outputs["Fac"], sub.inputs[0])
    nt.links.new(edge_w.outputs["Value"], sub.inputs[1])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = bias
    ramp.color_ramp.elements[1].position = bias + 0.06
    nt.links.new(sub.outputs["Value"], ramp.inputs["Fac"])
    return ramp.outputs["Color"]


def _mat(name: str) -> tuple[Any, Any, Any]:
    """New material; returns (material, node tree, Principled BSDF)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    return m, nt, nt.nodes["Principled BSDF"]


def wood_paint(axis: int) -> Any:
    """Faded teal paint over wood; grain streaks run along ``axis`` (0=x, 1=y, 2=z)."""
    m, nt, p = _mat(f"hi_wood_{'xyz'[axis]}")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    scale = [40.0, 40.0, 40.0]
    scale[axis] = 2.0  # stretch along the plank
    mp.inputs["Scale"].default_value = scale
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    grain = _node(nt, "ShaderNodeTexNoise", Scale=3.0, Detail=8.0, Distortion=0.6)
    nt.links.new(mp.outputs["Vector"], grain.inputs["Vector"])
    wood = nt.nodes.new("ShaderNodeValToRGB")
    wood.color_ramp.elements[0].color = (0.10, 0.045, 0.018, 1)
    wood.color_ramp.elements[1].color = (0.42, 0.24, 0.11, 1)
    nt.links.new(grain.outputs["Fac"], wood.inputs["Fac"])
    paint = nt.nodes.new("ShaderNodeMix")
    paint.data_type = "RGBA"
    mask = _chip_mask(nt, 7.0, 0.42)
    nt.links.new(mask, paint.inputs[0])
    nt.links.new(wood.outputs["Color"], paint.inputs[6])  # A = bare wood (mask 0, chipped)
    paint.inputs[7].default_value = (0.08, 0.30, 0.28, 1)  # B = teal paint (mask 1)
    nt.links.new(paint.outputs[2], p.inputs["Base Color"])
    rough = nt.nodes.new("ShaderNodeMapRange")
    rough.inputs["To Min"].default_value = 0.85
    rough.inputs["To Max"].default_value = 0.5
    nt.links.new(mask, rough.inputs["Value"])
    nt.links.new(rough.outputs["Result"], p.inputs["Roughness"])
    return m


def band_steel() -> Any:
    """Black paint chipped down to bright steel (metallic jumps 0 -> 1)."""
    m, nt, p = _mat("hi_band")
    mask = _chip_mask(nt, 12.0, 0.45)
    paint = nt.nodes.new("ShaderNodeMix")
    paint.data_type = "RGBA"
    paint.inputs[6].default_value = (0.60, 0.60, 0.62, 1)  # A = bare steel
    paint.inputs[7].default_value = (0.012, 0.014, 0.018, 1)
    nt.links.new(mask, paint.inputs[0])
    nt.links.new(paint.outputs[2], p.inputs["Base Color"])
    inv = nt.nodes.new("ShaderNodeMath")
    inv.operation = "SUBTRACT"
    inv.inputs[0].default_value = 1.0
    nt.links.new(mask, inv.inputs[1])
    nt.links.new(inv.outputs["Value"], p.inputs["Metallic"])
    rough = nt.nodes.new("ShaderNodeMapRange")
    rough.inputs["To Min"].default_value = 0.38
    rough.inputs["To Max"].default_value = 0.55
    nt.links.new(mask, rough.inputs["Value"])
    nt.links.new(rough.outputs["Result"], p.inputs["Roughness"])
    return m


def steel(name: str, color: tuple[float, float, float], rough: float) -> Any:
    """Metallic steel material."""
    m, _, p = _mat(name)
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = 1.0
    p.inputs["Roughness"].default_value = rough
    return m


def dull(name: str, color: tuple[float, float, float]) -> Any:
    """Fully rough, non-metal material (used for the dark inner core)."""
    m, _, p = _mat(name)
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = 1.0
    return m


# --------------------------------------------------------------------------
# High-poly parts
# --------------------------------------------------------------------------
def dent_texture() -> Any:
    """Shared cloud-noise texture for dents (created after the scene reset)."""
    tex = bpy.data.textures.get("dent")
    if tex is None:
        tex = bpy.data.textures.new("dent", "CLOUDS")
        tex.noise_scale, tex.noise_depth, tex.contrast = 0.12, 3, 1.6
    return tex


def part(
    name: str,
    size: tuple[float, float, float],
    loc: tuple[float, float, float],
    mat: Any,
    bevel: float = 0.0025,
    dent: float = 0.0,
) -> Any:
    """Bevelled box, subdivided to ``CELL`` edges, optionally dent-displaced, at ``loc``."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, profile=0.5, affect="EDGES")
    for _ in range(9):
        long = [e for e in bm.edges if e.calc_length() > CELL * 1.5]
        if not long:
            break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for poly in me.polygons:
        poly.use_smooth = True
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    bpy.context.scene.collection.objects.link(ob)
    if dent:
        mod = ob.modifiers.new("dent", "DISPLACE")
        mod.texture, mod.texture_coords = dent_texture(), "GLOBAL"
        mod.strength, mod.mid_level, mod.direction = dent, 0.55, "NORMAL"
        ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
        ob.data = bpy.data.meshes.new_from_object(ev)
        ob.data.materials.append(mat)
        ob.modifiers.clear()
    return ob


def build_high() -> Any:
    """High-poly crate (planks, bands, rivets) used as the bake source."""
    parts: list[Any] = []
    wood = [wood_paint(a) for a in range(3)]
    steel_band, steel_pin = band_steel(), steel("hi_pin", (0.5, 0.5, 0.52), 0.4)
    core = dull("hi_core", (0.03, 0.02, 0.012))
    parts.append(part("core", (W - 2 * T - 0.002, D - 2 * T - 0.002, H - T - 0.01), (0, 0, (H - T) / 2 + 0.005), core, 0))
    ph = (H - T) / 4
    for i in range(4):  # side-by-side planks, slightly different thickness
        z = ph * (i + 0.5)
        th = T + random.uniform(-0.0012, 0.0012)
        for s in (-1, 1):
            parts.append(part(f"pf{i}{s}", (W, th, ph - GAP), (0, s * (D / 2 - T / 2), z), wood[0], dent=0.005))
            parts.append(part(f"ps{i}{s}", (th, D - 2 * T, ph - GAP), (s * (W / 2 - T / 2), 0, z), wood[1], dent=0.005))
    lw = D / 4
    for i in range(4):
        parts.append(part(f"pt{i}", (W, lw - GAP, T), (0, -D / 2 + lw * (i + 0.5), H - T / 2), wood[0], dent=0.005))
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(part(f"post{sx}{sy}", (0.04, 0.04, H - T), (sx * (W / 2 - T - 0.02), sy * (D / 2 - T - 0.02), (H - T) / 2), wood[2], 0.002))
    # Bands: four strips per loop, hugging the planks.
    for bz in BAND_Z:
        for s in (-1, 1):
            parts.append(part("bandf", (W + 2 * BAND_T, BAND_T, BAND_H), (0, s * (D / 2 + BAND_T / 2), bz), steel_band, 0.0015, 0.0006))
            parts.append(part("bands", (BAND_T, D, BAND_H), (s * (W / 2 + BAND_T / 2), 0, bz), steel_band, 0.0015, 0.0006))
    # Rivets and nails share one mesh each (linked duplicates).
    rivet_me = bpy.data.meshes.new("rivet")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=0.008)
    bmesh.ops.scale(bm, vec=(1, 1, 0.55), verts=bm.verts)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.0005], context="VERTS")
    bm.to_mesh(rivet_me)
    bm.free()
    rivet_me.materials.append(steel_pin)
    for poly in rivet_me.polygons:
        poly.use_smooth = True
    nail_me = bpy.data.meshes.new("nail")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.0048, radius2=0.0036, depth=0.0025)
    bm.to_mesh(nail_me)
    bm.free()
    nail_me.materials.append(steel_pin)

    def put(me: Any, loc: tuple[float, float, float], rot: tuple[float, float, float]) -> None:
        o = bpy.data.objects.new("pin", me)
        o.location, o.rotation_euler = loc, rot
        bpy.context.scene.collection.objects.link(o)
        parts.append(o)

    q = math.pi / 2
    for bz in BAND_Z:
        for k in range(-4, 5):
            x = k * 0.1
            put(rivet_me, (x, -(D / 2 + BAND_T), bz), (q, 0, 0))
            put(rivet_me, (x, D / 2 + BAND_T, bz), (-q, 0, 0))
        for k in range(-2, 3):
            y = k * 0.1
            put(rivet_me, (W / 2 + BAND_T, y, bz), (0, q, 0))
            put(rivet_me, (-(W / 2 + BAND_T), y, bz), (0, -q, 0))
    for i in range(4):  # nails near the plank ends (front/back/top)
        for s in (-1, 1):
            z = ph * (i + 0.5)
            put(nail_me, (s * 0.42, -D / 2 - 0.0008, z), (q, 0, 0))
            put(nail_me, (s * 0.42, D / 2 + 0.0008, z), (-q, 0, 0))
            for e in (-1, 1):
                put(nail_me, (e * 0.42, -D / 2 + lw * (i + 0.5), H + 0.0008), (0, 0, 0))
            put(nail_me, (s * (W / 2 + 0.0008), (-0.2 if i % 2 else 0.2), z), (0, q, 0))
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    with bpy.context.temp_override(active_object=parts[0], selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    high = bpy.context.view_layer.objects.active
    high.name = "crate_high"
    return high


# --------------------------------------------------------------------------
# Low-poly
# --------------------------------------------------------------------------
def build_low() -> Any:
    """Low-poly crate target that receives the bake."""
    bm = bmesh.new()

    def box(size: tuple[float, float, float], loc: tuple[float, float, float], bevel: float) -> None:
        tmp = bmesh.new()
        bmesh.ops.create_cube(tmp, size=1.0)
        bmesh.ops.scale(tmp, vec=size, verts=tmp.verts)
        bmesh.ops.translate(tmp, vec=loc, verts=tmp.verts)
        bmesh.ops.bevel(tmp, geom=list(tmp.edges), offset=bevel, segments=1, affect="EDGES")
        me = bpy.data.meshes.new("t")
        tmp.to_mesh(me)
        tmp.free()
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)

    box((W, D, H), (0, 0, H / 2), 0.004)
    for bz in BAND_Z:
        for s in (-1, 1):
            box((W + 2 * BAND_T, BAND_T, BAND_H), (0, s * (D / 2 + BAND_T / 2), bz), 0.0015)
            box((BAND_T, D, BAND_H), (s * (W / 2 + BAND_T / 2), 0, bz), 0.0015)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    me = bpy.data.meshes.new("crate_low")
    bm.to_mesh(me)
    bm.free()
    for poly in me.polygons:
        poly.use_smooth = False  # hard edges: tangent-space bake stays clean with split normals
    ob = bpy.data.objects.new("crate_low", me)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004)
    bpy.ops.uv.pack_islands(rotate=True, margin=0.004)  # tighter than smart_project's own pack
    bpy.ops.object.mode_set(mode="OBJECT")
    return ob


def tri_count(ob: Any) -> int:
    """Triangle count of a mesh object."""
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def main() -> None:
    """Build high and low crates, bake high-to-low and export the GLB."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    high = build_high()
    low = build_low()
    print(f"HIGH tris={tri_count(high)} LOW tris={tri_count(low)}")

    res = bake_high_to_low([high], low, SIZE, OUT, name="crate", extrusion=0.02, max_ray_distance=0.06, ao_samples=48)
    print("BAKE", res["paths"], res["stats"])

    views = ((35.0, 25.0), (215.0, 25.0))
    hi_png = studio_render([high], os.path.join(OUT, "high.png"), views, samples=24)
    lo_png = studio_render([low], os.path.join(OUT, "low.png"), views, samples=24)
    for i in range(len(views)):
        compare_sheet(hi_png[i], lo_png[i], os.path.join(OUT, f"compare_{i}.png"))
    turntable_contact_sheet([low], os.path.join(OUT, "turntable.png"), n=8)

    info = export_glb([low], os.path.join(OUT, "crate.glb"))
    print("EXPORT", info)
    lod = make_lod_and_instances(low, ratios=(1.0, 0.5, 0.2), instances=[((1.0, 0, 0), 0.3), ((0, 1.0, 0), 1.0)])
    print("LODS", [(o.name, tri_count(o)) for o in lod["lods"]], "inst", [o.name for o in lod["instances"]])
    export_glb([*lod["root"], *lod["instances"]], os.path.join(OUT, "crate_instanced.glb"), gpu_instances=True, optimize=False)
    r = subprocess.run(
        ["node", os.path.join(LIB, "qa_glb.mjs"), info["optimized"], "--max-tris", "8000", "--max-materials", "4"],
        cwd=REPO, capture_output=True, text=True, check=False,
    )
    print(r.stdout[-1200:], r.stderr[-300:])
    if r.returncode != 0:
        raise SystemExit("qa_glb.mjs failed")


main()
