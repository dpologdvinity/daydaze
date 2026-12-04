"""Benchmark #6: two-story suburban house, DOWNLOAD path (Blender 5.3, headless).

Source:  "Brick Colonial House" by Vavtrudner (CC-BY-4.0), 99k tris, one baked 2k material
URL:     https://sketchfab.com/3d-models/brick-colonial-house-a675eab5c9514b758213fea4de1f11a7
Credit:  This work is based on "Brick Colonial House" by Vavtrudner, licensed CC-BY-4.0.
Why:     decide.py ranked photoscan-ish and ranch houses first; this is the only generic two-story
         brick house with door, porch steps, chimneys and glazed sash windows in budget range.

Chain (from the repo root; fetch needs keys, so it goes through with-env.sh):
  bash scripts/with-env.sh python3 -I art/lib/blender/acquire.py fetch \
      sketchfab:a675eab5c9514b758213fea4de1f11a7 /tmp/benchmark/house/dl_colonial
  nice -n 19 blender -b --factory-startup --python-exit-code 1 --python art/benchmark/house/build.py -- \
      --stage ship --src /tmp/benchmark/house/dl_colonial/scene.gltf --out /tmp/benchmark/house/ship
  nice -n 19 blender -b --factory-startup --python-exit-code 1 --python art/benchmark/house/build.py -- \
      --stage render --src /tmp/benchmark/house/dl_colonial/scene.gltf --out /tmp/benchmark/house/ship
  (--stage cand renders only the normalized download, used to compare candidates.)

Units: meters, Z up, front (door side) toward -Y, origin at ground center, width 10 m.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path
from typing import Any

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "art" / "lib" / "blender"))
import fast_preview  # noqa: E402
import kitbash  # noqa: E402
import lookdev  # noqa: E402
import optimize_model  # noqa: E402

WIDTH_M = 10.0
NAME = "house"
# Views: azimuth deg from -Y toward +X, elevation deg, camera distance, look-at height, lens mm.
VIEWS = {
    "front": (0.0, 6.0, 24.0, 3.5, 50),
    "front34": (40.0, 12.0, 24.0, 3.5, 50),
    "back34": (215.0, 14.0, 24.0, 3.5, 50),
    "closeup": (15.0, 4.0, 7.5, 1.8, 50),
}


def load_normalized(src: str, forward: str) -> list[bpy.types.Object]:
    """Import the download, 10 m wide on X, ground at z=0, door toward -Y."""
    kitbash.clean_scene()  # --factory-startup leaves a Cube that pollutes bboxes
    objs = kitbash.import_asset(Path(src))
    kitbash.normalize(objs, length_m=WIDTH_M, long_axis="X", forward=forward)
    return list(objs)


def make_glass() -> bpy.types.Material:
    """Clear glass: transmission, exported as KHR_materials_transmission, kept out of the bake."""
    m = bpy.data.materials.new("glass")
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (0.75, 0.85, 0.9, 1)
    p.inputs["Roughness"].default_value = 0.03
    p.inputs["Transmission Weight"].default_value = 1.0
    p.inputs["IOR"].default_value = 1.45
    return m


# Window pane centers (x, z, width, height) in the normalized frame, measured from a front render of
# the download (5 x 2 sash windows, 3 dormers). The download paints its panes into one texture, so
# real glass is added as thin quads just in front of each pane's surface (found by ray cast).
PANES = (
    [(x, 1.63, 0.85, 1.45) for x in (-3.9, -2.1, 2.1, 3.9)]
    + [(x, 3.6, 0.85, 1.45) for x in (-3.9, -2.1, 0.0, 2.1, 3.9)]
    + [(x, 5.38, 0.55, 0.85) for x in (-2.1, 0.0, 2.1)]
)


def add_glass(meshes: list[bpy.types.Object], debug_red: bool = False) -> bpy.types.Object:
    """Add one glass object (a quad per window) 1 cm in front of the surface found behind each pane."""
    sc = bpy.context.scene
    dg = bpy.context.evaluated_depsgraph_get()
    mat = make_glass()
    if debug_red:
        mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1, 0, 0, 1)
        mat.node_tree.nodes["Principled BSDF"].inputs["Transmission Weight"].default_value = 0.0
    verts: list[tuple[float, float, float]] = []
    faces: list[tuple[int, int, int, int]] = []
    for x, z, w, h in PANES:
        ok, loc, _n, _i, _o, _m = sc.ray_cast(dg, Vector((x, -30.0, z)), Vector((0, 1, 0)))
        if not ok:
            raise RuntimeError(f"no surface behind pane at x={x} z={z}")
        y = loc.y - 0.01
        i = len(verts)
        verts += [(x - w / 2, y, z - h / 2), (x + w / 2, y, z - h / 2), (x + w / 2, y, z + h / 2), (x - w / 2, y, z + h / 2)]
        faces.append((i, i + 1, i + 2, i + 3))  # normal toward -Y, the front
    me = bpy.data.meshes.new("glass")
    me.from_pydata(verts, [], faces)
    me.uv_layers.new(name="UVMap")
    me.materials.append(mat)
    ob = bpy.data.objects.new("glass", me)
    sc.collection.objects.link(ob)
    return ob


def planar_prepass(meshes: list[bpy.types.Object], degrees: float) -> None:
    """Dissolve near-coplanar triangles (walls, roof planes) before the generic collapse, so flat faces stay flat."""
    for o in meshes:
        m = o.modifiers.new("planar", "DECIMATE")
        m.decimate_type = "DISSOLVE"
        m.angle_limit = math.radians(degrees)
        m.delimit = {"UV", "MATERIAL"}
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=m.name)
    print("@@PLANAR", degrees, sum(len(o.data.polygons) for o in meshes))


def ship(src: str, out: Path, budget: str, method: str, forward: str, planar: float) -> dict[str, Any]:
    """Normalize, add glass, optimize to the budget (QA runs inside), write ship.json."""
    meshes = load_normalized(src, forward)
    if planar > 0:
        planar_prepass(meshes, planar)
    meshes.append(add_glass(meshes))
    before = kitbash.report(meshes)
    res = optimize_model.optimize_to_budget(meshes, budget=budget, out_dir=str(out), name=NAME, method=method)
    (out / "ship.json").write_text(json.dumps({"before": before, "optimize": res}, indent=1, default=str))
    print("@@SHIP", json.dumps({k: res.get(k) for k in ("before", "after", "method_used", "silhouette_iou", "qa")}, default=str)[:3000])
    return res


def render_views(prefix: str, out: Path, quality: str, kind: str) -> None:
    """Render the scene's meshes from the fixed views on a lawn plane."""
    sc = bpy.context.scene
    lookdev.studio(sc, kind, ambient=0.9)
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -0.001))
    ground = bpy.context.object
    mat = bpy.data.materials.new("lawn")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.12, 0.22, 0.07, 1)
    mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.95
    ground.data.materials.append(mat)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 1280, 800
    for name, (az, el, d, tz, lens) in VIEWS.items():
        cam.data.lens = lens
        a, e = math.radians(az), math.radians(el)
        tgt = Vector((0, 0, tz))
        cam.location = tgt + Vector((d * math.sin(a) * math.cos(e), -d * math.cos(a) * math.cos(e), d * math.sin(e)))
        cam.rotation_euler = (tgt - cam.location).to_track_quat("-Z", "Y").to_euler()
        fast_preview.apply_fast_preview(sc, quality, threads=3)
        sc.render.filepath = str(out / f"{prefix}_{name}.png")
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(ground)
    bpy.data.objects.remove(cam)


def mask_check(src: str, out: Path, quality: str, forward: str) -> None:
    """Render the front with the glass-mask faces painted red (debug)."""
    meshes = load_normalized(src, forward)
    add_glass(meshes, debug_red=True)
    render_views("mask", out, quality, "outdoor_overcast")


def render(src: str, out: Path, quality: str, kind: str, forward: str, glb: str | None) -> None:
    """Before (normalized download) and, with --glb, after (shipped GLB) from identical cameras."""
    load_normalized(src, forward)
    render_views("before", out, quality, kind)
    if glb:
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o)
        bpy.ops.import_scene.gltf(filepath=glb)
        after = [o for o in bpy.data.objects if o.type == "MESH"]
        print("@@AFTER", json.dumps(kitbash.report(after), default=str))
        render_views("after", out, quality, kind)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=("ship", "render", "cand", "mask"), required=True)
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--budget", default="large")
    ap.add_argument("--method", default="auto")
    ap.add_argument("--forward", default="-Y")
    ap.add_argument("--planar", type=float, default=0.0, help="planar dissolve angle in degrees before optimizing")
    ap.add_argument("--glb")
    ap.add_argument("--kind", default="outdoor_overcast")
    ap.add_argument("--quality", default="draft")
    a = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    if a.stage == "ship":
        ship(a.src, out, a.budget, a.method, a.forward, a.planar)
    elif a.stage == "mask":
        mask_check(a.src, out, a.quality, a.forward)
    else:
        render(a.src, out, a.quality, a.kind, a.forward, a.glb if a.stage == "render" else None)


main()
