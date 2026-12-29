"""Ship stage of the oak tree benchmark: optimize the raw GLBs, run qa_glb on each LOD, render, compare to a photo.

Reads <work>/oak_<variant>_lod{0,1}.glb written by build.py (stage assemble), writes
<work>/shipped/oak_<variant>_lod{0,1}.opt.glb (meshopt + WebP through gltf-transform, as export_pipeline does),
renders into <renders>/ and writes <work>/ship_data.json (merged into report.json by hand).

    nice -n 19 timeout 900 blender --background --factory-startup --python-exit-code 1 \
        --python art/benchmark/tree/ship.py -- /tmp/benchmark/tree/work /tmp/benchmark/tree/renders [ref.jpg]

Renders import the RAW glb (Blender does not read meshopt); QA reads the optimized one.
"""

from __future__ import annotations

import json
import math
import os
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

# Leaf color variants to optimize, QA and render (built by build.py).
VARIANTS = ("summer", "turning", "autumn")
# Per-LOD qa_glb.mjs budgets: triangles, materials, draw calls, texture px, VRAM (MB).
QA_FLAGS = {
    "lod0": ["--max-tris", "15000", "--max-materials", "3", "--max-draws", "3", "--max-tex", "1024", "--max-vram-mb", "48"],
    "lod1": ["--max-tris", "1500", "--max-materials", "3", "--max-draws", "3", "--max-tex", "1024", "--max-vram-mb", "48"],
}
# Look-at point for the review cameras: mid-crown height (m).
CENTER = Vector((0.0, 0.0, 5.0))


def _argv() -> list[str]:
    """Arguments after `--` on the Blender command line."""
    return sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []


def optimize_and_qa(work: str) -> dict[str, Any]:
    """gltf-transform optimize each raw GLB, then qa_glb (--json) with the LOD's budget."""
    out_dir = os.path.join(work, "shipped")
    os.makedirs(out_dir, exist_ok=True)
    data: dict[str, Any] = {}
    for v in VARIANTS:
        for lod in ("lod0", "lod1"):
            raw = os.path.join(work, f"oak_{v}_{lod}.glb")
            opt = os.path.join(out_dir, f"oak_{v}_{lod}.opt.glb")
            cmd = ["npx", "-y", GLTF_TRANSFORM, "optimize", raw, opt, "--compress", "meshopt", "--texture-compress", "webp",
                   "--flatten", "false", "--palette", "false", "--prune-attributes", "false"]
            subprocess.run(cmd, capture_output=True, text=True, check=True)
            qa = subprocess.run(["node", os.path.join(LIB, "qa_glb.mjs"), opt, *QA_FLAGS[lod], "--json"], capture_output=True, text=True, check=False)
            try:
                rep: Any = json.loads(qa.stdout.splitlines()[0])  # line 2 is "QA PASS" or "QA FAIL"
            except json.JSONDecodeError:
                rep = {"raw_stdout": qa.stdout[-800:], "stderr": qa.stderr[-400:]}
            data[f"{v}_{lod}"] = {"exit": qa.returncode, "kb": round(os.path.getsize(opt) / 1024), "qa": rep}
            print("QA", v, lod, qa.returncode, json.dumps(rep)[:600])
    return data


def scene_setup() -> None:
    """Empty scene, golden-hour sky, a sun lamp for shadows, a grass-toned ground disc."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    lookdev.studio(sc, "golden_hour", strength=0.9)
    sc.view_settings.view_transform = "AgX"
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.0
    sun.data.angle = math.radians(2.5)
    sun.rotation_euler = (math.radians(55), 0, math.radians(-40))
    sc.collection.objects.link(sun)
    bpy.ops.mesh.primitive_circle_add(vertices=64, radius=60.0, fill_type="NGON")
    g = bpy.context.active_object
    m = bpy.data.materials.new("grass")
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (0.09, 0.16, 0.04, 1)
    b.inputs["Roughness"].default_value = 0.95
    g.data.materials.append(m)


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


def render(png: str, tier: str = "draft") -> None:
    """Render the current scene to png at the given fast-preview tier."""
    fast_preview.apply_fast_preview(bpy.context.scene, tier, threads=3)
    fast_preview.timed_render(bpy.context.scene, png, tier)


def renders(work: str, out: str) -> list[str]:
    """Three views and a canopy close-up of LOD0 (summer), LOD0 beside LOD1, and the three variants in a row."""
    os.makedirs(out, exist_ok=True)
    pngs: list[str] = []
    scene_setup()
    place(os.path.join(work, "oak_summer_lod0.glb"))
    for name, az, el, dist, tgt, lens, res in (
        ("view_front", 15, 6, 34, CENTER, 45, (720, 800)),
        ("view_side", 105, 12, 34, CENTER, 45, (720, 800)),
        ("view_back_high", 200, 22, 34, CENTER, 45, (720, 800)),
        ("canopy_closeup", 30, 10, 6.5, Vector((2.0, -3.0, 6.5)), 50, (800, 700)),
        ("trunk_closeup", 20, 5, 7, Vector((0, 0, 1.6)), 45, (700, 800)),
    ):
        camera(az, el, dist, tgt, lens, res)
        p = os.path.join(out, f"oak_{name}.png")
        render(p, "review" if "closeup" in name else "draft")
        pngs.append(p)
    scene_setup()
    place(os.path.join(work, "oak_summer_lod0.glb"), -8)
    place(os.path.join(work, "oak_summer_lod1.glb"), 8)
    camera(0, 6, 46, Vector((0, 0, 5)), 45, (1000, 560))
    p = os.path.join(out, "oak_lod0_vs_lod1.png")
    render(p, "draft")
    pngs.append(p)
    scene_setup()
    for i, v in enumerate(VARIANTS):
        place(os.path.join(work, f"oak_{v}_lod0.glb"), (i - 1) * 16)
    camera(0, 6, 66, Vector((0, 0, 5)), 45, (1100, 520))
    p = os.path.join(out, "oak_variants.png")
    render(p, "draft")
    pngs.append(p)
    return pngs


def appearance_vs_photo(work: str, out: str, ref: str) -> dict[str, Any]:
    """Palette, tone and detail of the front render against the photo; masks: non-sky pixels in the photo, the object in the render."""
    scene_setup()
    objs = place(os.path.join(work, "oak_summer_lod0.glb"))
    sc = bpy.context.scene
    sc.render.film_transparent = True
    for o in [o for o in bpy.data.objects if o.name == "Circle"]:
        o.hide_render = True
    camera(15, 6, 34, CENTER, 45, (720, 800))
    png = os.path.join(out, "oak_appearance.png")
    render(png, "draft")
    photo, _ = appearance._load(ref)
    sky = ((photo[..., 2] > photo[..., 0] + 0.06) & (photo.mean(axis=2) > 0.5)) | (photo.mean(axis=2) > 0.85)
    mask_ref = ~sky
    mask_ref[int(photo.shape[0] * 0.78) :] = False  # drop the lawn
    rep = appearance.report(ref, png, mask_ref=mask_ref, mask_model=appearance.visible_mask(sc, [o for o in objs if o.type == "MESH"]))
    data = {"verdict": appearance.verdict(rep), "report": json.loads(json.dumps(rep, default=lambda o: float(o) if hasattr(o, "__float__") else str(o)))}
    try:
        appearance.write_report_png(os.path.join(out, "appearance_report.png"), ref, png, rep, mask_ref=mask_ref)
    except Exception as e:  # noqa: BLE001 - the report image is best-effort
        print("report png failed", e)
    return data


if __name__ == "__main__":
    a = _argv()
    work, out = a[0], a[1]
    ref = a[2] if len(a) > 2 else ""
    result: dict[str, Any] = {"qa": optimize_and_qa(work)}
    result["pngs"] = renders(work, out)
    if ref:
        result["appearance"] = appearance_vs_photo(work, out, ref)
    with open(os.path.join(work, "ship_data.json"), "w") as f:
        json.dump(result, f, indent=1, default=str)
    print("SHIP_DONE", json.dumps({"qa": {k: v["exit"] for k, v in result["qa"].items()}, "pngs": result["pngs"]}))
    _ = np  # numpy is used by appearance masks above
