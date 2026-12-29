"""Ship stage of the potted rubber plant benchmark: optimize the raw GLBs, QA them, render, compare to a photo.

Reads <work>/plant_{lod0,lod1,dark_lod0}.glb written by build.py, writes <work>/shipped/*.opt.glb (meshopt + WebP
through gltf-transform), runs qa_glb.mjs on each, inspects the GLB JSON (alphaMode, doubleSided), renders into
<renders>/ and writes <work>/ship_data.json. Renders import the RAW glb (Blender does not read meshopt).

    nice -n 19 timeout 900 blender --background --factory-startup --python-exit-code 1 \
        --python art/benchmark/plant/ship.py -- /tmp/benchmark/plant/work /tmp/benchmark/plant/renders [ref.jpg]
"""

from __future__ import annotations

import json
import math
import os
import struct
import subprocess
import sys
from typing import Any

import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.path.join(HERE, "..", "..", "lib", "blender")
sys.path.insert(0, LIB)

import appearance  # noqa: E402
import fast_preview  # noqa: E402
import kitbash  # noqa: E402
import lookdev  # noqa: E402
from export_pipeline import GLTF_TRANSFORM  # noqa: E402

# The three shipped variants: near, far, and a darker-leaf color variant of the near mesh.
LODS = ("lod0", "lod1", "dark_lod0")
# Per-LOD qa_glb.mjs budgets: triangles, materials, draw calls, texture px, VRAM (MB).
QA = {
    "lod0": ["--max-tris", "8000", "--max-materials", "3", "--max-draws", "3", "--max-tex", "1024", "--max-vram-mb", "48"],
    "dark_lod0": ["--max-tris", "8000", "--max-materials", "3", "--max-draws", "3", "--max-tex", "1024", "--max-vram-mb", "48"],
    "lod1": ["--max-tris", "1500", "--max-materials", "3", "--max-draws", "3", "--max-tex", "1024", "--max-vram-mb", "48"],
}
# Look-at point for the review cameras: about the plant's mid height (m).
CENTER = Vector((0.0, 0.0, 0.55))


def _argv() -> list[str]:
    """Arguments after `--` on the Blender command line."""
    return sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []


def glb_json(path: str) -> dict[str, Any]:
    """Parse the JSON chunk of a GLB file."""
    with open(path, "rb") as f:
        _, _, _ = struct.unpack("<4sII", f.read(12))
        n, _t = struct.unpack("<I4s", f.read(8))
        return json.loads(f.read(n))


def optimize_and_qa(work: str) -> dict[str, Any]:
    """Run gltf-transform optimize on each LOD GLB, then QA them; returns per-LOD stats."""
    out_dir = os.path.join(work, "shipped")
    os.makedirs(out_dir, exist_ok=True)
    data: dict[str, Any] = {}
    for lod in LODS:
        raw = os.path.join(work, f"plant_{lod}.glb")
        opt = os.path.join(out_dir, f"plant_{lod}.opt.glb")
        cmd = ["npx", "-y", GLTF_TRANSFORM, "optimize", raw, opt, "--compress", "meshopt", "--texture-compress", "webp",
               "--flatten", "false", "--palette", "false", "--prune-attributes", "false"]
        subprocess.run(cmd, capture_output=True, text=True, check=True)
        qa = subprocess.run(["node", os.path.join(LIB, "qa_glb.mjs"), opt, *QA[lod], "--long-axis", "any", "--json"], capture_output=True, text=True, check=False)
        try:
            rep: Any = json.loads(qa.stdout.splitlines()[0])
        except (json.JSONDecodeError, IndexError):
            rep = {"raw_stdout": qa.stdout[-800:], "stderr": qa.stderr[-400:]}
        js = glb_json(opt)
        mats = [{"name": m.get("name"), "alphaMode": m.get("alphaMode", "OPAQUE"), "doubleSided": m.get("doubleSided", False),
                 "extensions": sorted(m.get("extensions", {}))} for m in js.get("materials", [])]
        data[lod] = {"exit": qa.returncode, "kb": round(os.path.getsize(opt) / 1024), "qa": rep, "materials": mats,
                     "extensionsUsed": js.get("extensionsUsed", [])}
        print("QA", lod, qa.returncode, json.dumps(rep)[:500], json.dumps(mats))
    return data


def scene_setup() -> None:
    """Indoor window light: soft sky from the product rig, a big warm window area light, light wood floor, pale wall."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    lookdev.studio(sc, "outdoor_overcast", strength=0.25)
    sc.view_settings.view_transform = "AgX"
    win = bpy.data.objects.new("window", bpy.data.lights.new("window", "AREA"))
    win.data.shape, win.data.size, win.data.size_y, win.data.energy = "RECTANGLE", 1.6, 2.0, 380.0
    win.data.color = (1.0, 0.93, 0.82)
    win.location = (-2.4, -1.6, 1.4)
    win.rotation_euler = (math.radians(90), 0, math.radians(-55))
    sc.collection.objects.link(win)
    for name, size, loc, rot, col, rough in (
        ("floor", 8.0, (0, 0, -0.001), (0, 0, 0), (0.22, 0.15, 0.10, 1), 0.5),
        ("wall", 8.0, (0, 1.6, 2.0), (math.radians(90), 0, 0), (0.78, 0.76, 0.72, 1), 0.9),
    ):
        bpy.ops.mesh.primitive_plane_add(size=size, location=loc, rotation=rot)
        p = bpy.context.active_object
        p.name = name
        m = bpy.data.materials.new(name)
        b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        b.inputs["Base Color"].default_value = col
        b.inputs["Roughness"].default_value = rough
        p.data.materials.append(m)


def camera(az: float, el: float, dist: float, target: Vector, lens: float, res: tuple[int, int]) -> None:
    """Replace the scene camera with one orbiting target at azimuth az, elevation el degrees."""
    sc = bpy.context.scene
    for o in [o for o in bpy.data.objects if o.type == "CAMERA"]:
        bpy.data.objects.remove(o, do_unlink=True)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.data.lens = lens
    a, e = math.radians(az), math.radians(el)
    cam.location = target + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = res


def place(raw: str, x: float = 0.0) -> list[Any]:
    """Import a GLB and shift its root objects by x meters."""
    objs = kitbash.import_asset(raw)
    for o in objs:
        if o.parent is None:
            o.location.x += x
    return objs


def render(png: str, tier: str) -> None:
    """Render the current scene to png at the given fast-preview tier."""
    fast_preview.apply_fast_preview(bpy.context.scene, tier, threads=3)
    fast_preview.timed_render(bpy.context.scene, png, tier)


def renders(work: str, out: str, tier: str) -> list[str]:
    """Render the standard review views of the plant; returns the PNG paths."""
    os.makedirs(out, exist_ok=True)
    pngs: list[str] = []
    scene_setup()
    place(os.path.join(work, "plant_lod0.glb"))
    for name, az, el, dist, tgt, lens, res in (
        ("view_front", 10, 8, 2.9, CENTER, 50, (700, 900)),
        ("view_side", 100, 12, 2.9, CENTER, 50, (700, 900)),
        ("view_left_high", -50, 28, 2.9, CENTER, 50, (700, 900)),
        ("leaf_closeup", 15, 8, 1.1, Vector((0.1, 0.0, 0.85)), 50, (800, 700)),
        ("pot_closeup", 25, 18, 1.0, Vector((0, 0, 0.2)), 50, (800, 700)),
    ):
        camera(az, el, dist, tgt, lens, res)
        p = os.path.join(out, f"plant_{name}.png")
        render(p, tier)
        pngs.append(p)
    scene_setup()
    place(os.path.join(work, "plant_lod0.glb"), -0.7)
    place(os.path.join(work, "plant_lod1.glb"), 0.7)
    camera(0, 8, 3.4, CENTER, 50, (1000, 700))
    p = os.path.join(out, "plant_lod0_vs_lod1.png")
    render(p, tier)
    pngs.append(p)
    scene_setup()
    place(os.path.join(work, "plant_lod0.glb"), -0.6)
    place(os.path.join(work, "plant_dark_lod0.glb"), 0.6)
    camera(0, 8, 3.4, CENTER, 50, (1000, 700))
    p = os.path.join(out, "plant_variants.png")
    render(p, tier)
    pngs.append(p)
    return pngs


def appearance_vs_photo(work: str, out: str, ref: str, tier: str) -> dict[str, Any]:
    """Render the front view and score its appearance against the reference photo."""
    scene_setup()
    objs = place(os.path.join(work, "plant_lod0.glb"))
    sc = bpy.context.scene
    camera(10, 8, 2.9, CENTER, 50, (700, 900))
    png = os.path.join(out, "plant_appearance.png")
    render(png, tier)
    rep = appearance.report(ref, png, mask_model=appearance.visible_mask(sc, [o for o in objs if o.type == "MESH"]))
    data = {"verdict": appearance.verdict(rep), "report": json.loads(json.dumps(rep, default=lambda o: float(o) if hasattr(o, "__float__") else str(o)))}
    try:
        appearance.write_report_png(os.path.join(out, "appearance_report.png"), ref, png, rep)
    except Exception as e:  # noqa: BLE001 - the report image is best-effort
        print("report png failed", e)
    return data


if __name__ == "__main__":
    a = _argv()
    work, out = a[0], a[1]
    ref = a[2] if len(a) > 2 and a[2] != "-" else ""
    tier = a[3] if len(a) > 3 else "draft"
    result: dict[str, Any] = {"qa": optimize_and_qa(work)}
    result["pngs"] = renders(work, out, tier)
    if ref:
        result["appearance"] = appearance_vs_photo(work, out, ref, tier)
    with open(os.path.join(work, "ship_data.json"), "w") as f:
        json.dump(result, f, indent=1, default=str)
    print("SHIP_DONE", json.dumps({"qa": {k: v["exit"] for k, v in result["qa"].items()}, "pngs": result["pngs"]}))
    _ = np
