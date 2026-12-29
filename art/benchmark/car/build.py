"""Benchmark #5: five-door hatchback, DOWNLOAD path (Blender 5.3, headless).

Source:  "Compact City Hatchback - Free Car" by FaxLab3D (CC-BY-4.0)
URL:     https://sketchfab.com/3d-models/compact-city-hatchback-free-car-ef5e5226a47d4d248a5a76f26c6854a1
Credit:  This work is based on "Compact City Hatchback - Free Car" by FaxLab3D, licensed CC-BY-4.0.
Why:     decide.py "hatchback car" ranked "Compact Hatch73" first (a retro 3-door, 16.8k tris, split
         materials) and this one second; the side-by-side candidate render showed this is the modern
         generic five-door the task asks for. Source is 7.6k tris, one baked 2k material, no logos.

Chain (run from the repo root; the fetch needs keys, so it goes through with-env.sh):
  bash scripts/with-env.sh python3 -I art/lib/blender/acquire.py fetch \
      sketchfab:ef5e5226a47d4d248a5a76f26c6854a1 /tmp/benchmark/car/dl_B
  nice -n 19 blender -b --factory-startup --python-exit-code 1 --python art/benchmark/car/build.py -- \
      --stage ship --src /tmp/benchmark/car/dl_B --out /tmp/benchmark/car/ship
  nice -n 19 blender -b --factory-startup --python-exit-code 1 --python art/benchmark/car/build.py -- \
      --stage render --src /tmp/benchmark/car/dl_B --out /tmp/benchmark/car/ship --quality draft

Units: meters, Z up, front toward -Y, origin at ground center, length 4.0 m.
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

# Overall length in meters of a compact hatchback.
LENGTH_M = 4.0
# Base name of the output files (<NAME>.opt.glb).
NAME = "hatchback"
# Three fixed views (azimuth deg from -Y toward +X, elevation deg); the same for before and after.
VIEWS = {"front34": (35.0, 14.0), "side": (90.0, 4.0), "rear34": (215.0, 14.0)}


def load_normalized(src: str) -> list[bpy.types.Object]:
    """Import the download and normalize it: 4.0 m long, origin at ground center, front toward -Y."""
    kitbash.clean_scene()  # --factory-startup leaves a Cube that pollutes bboxes
    objs = kitbash.import_asset(Path(src) / "scene.gltf")
    kitbash.normalize(objs, length_m=LENGTH_M, long_axis="Y", forward="-Y")  # length on Y, whichever axis it imported on
    return list(objs)  # normalize() leaves only live meshes in objs


def ship(src: str, out: Path, budget: str, method: str, max_tris: int | None) -> dict[str, Any]:
    """Normalize, optimize to the budget, QA (inside optimize_to_budget), write ship.json."""
    meshes = load_normalized(src)
    before = kitbash.report(meshes)
    res = optimize_model.optimize_to_budget(meshes, budget=budget, out_dir=str(out), name=NAME,
                                            method=method, max_tris=max_tris, clearcoat=(1.0, 0.05))  # car paint: KHR_materials_clearcoat
    rep = {"before": before, "optimize": res}
    (out / "ship.json").write_text(json.dumps(rep, indent=1, default=str))
    print("@@SHIP", json.dumps({k: res.get(k) for k in ("pass", "before", "after", "iou", "glb")}, default=str))
    return rep


def render_views(objs: list[bpy.types.Object], prefix: str, out: Path, quality: str) -> None:
    """Studio render of `objs` from the three fixed views on a grey ground."""
    sc = bpy.context.scene
    lookdev.studio(sc, "product", ambient=0.8)
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, 0))
    ground = bpy.context.object
    mat = bpy.data.materials.new("ground")
    mat.diffuse_color = (0.5, 0.5, 0.5, 1)
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.35, 0.35, 0.36, 1)
    mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.85
    ground.data.materials.append(mat)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.data.lens = 60
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 960, 600
    for name, (az, el) in VIEWS.items():
        d = 8.5
        a, e = math.radians(az), math.radians(el)
        cam.location = Vector((d * math.sin(a) * math.cos(e), -d * math.cos(a) * math.cos(e), 0.65 + d * math.sin(e)))
        cam.rotation_euler = (Vector((0, 0, 0.65)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        fast_preview.apply_fast_preview(sc, quality, threads=3)
        sc.render.filepath = str(out / f"{prefix}_{name}.png")
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(ground)
    bpy.data.objects.remove(cam)


def render(src: str, out: Path, quality: str) -> None:
    """Before (normalized download) and after (shipped GLB) from identical cameras."""
    meshes = load_normalized(src)
    render_views(meshes, "before", out, quality)
    for o in meshes:
        bpy.data.objects.remove(o)
    bpy.ops.import_scene.gltf(filepath=str(out / f"{NAME}.opt.glb"))
    after = [o for o in bpy.data.objects if o.type == "MESH"]
    print("@@AFTER", json.dumps(kitbash.report(after)))
    render_views(after, "after", out, quality)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=("ship", "render"), required=True)
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--budget", default="large")
    ap.add_argument("--method", default="voxel")
    ap.add_argument("--max-tris", type=int)
    ap.add_argument("--quality", default="draft")
    a = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    if a.stage == "ship":
        ship(a.src, out, a.budget, a.method, a.max_tris)
    else:
        render(a.src, out, a.quality)


main()
