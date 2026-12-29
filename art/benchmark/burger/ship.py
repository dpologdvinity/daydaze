"""Ship stage of the cheeseburger benchmark: build, QA, render, compare to a photo, write report.json.

Two modes in one file (source, author, license, URL: see build.py header: wallstreetgoat, CC-BY 4.0,
https://sketchfab.com/3d-models/cheeseburger-burger-low-poly-41219efc13364449ae0471c8b6418be1).

  Driver (plain python, repo root; runs everything, each Blender call under nice and a 900 s timeout):
    python3 -I art/benchmark/burger/ship.py --dl /tmp/benchmark/burger/dl --work /tmp/benchmark/burger/work \
        --renders /tmp/benchmark/burger/renders --ref /tmp/benchmark/burger/ref/<photo>.jpg [--tier draft]
  Render mode (inside Blender, called by the driver):
    blender -b --factory-startup --python art/benchmark/burger/ship.py -- --render <work> <renders> <ref> <tier>

The driver rebuilds from scratch: it refuses a non-empty --work so an old work.blend or GLB can never be reused.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
LIB = REPO / "art" / "lib" / "blender"
# QA budget for a hero food prop: triangles, materials, draw calls, texture px and VRAM (MB).
QA_ARGS = ["--max-tris", "5000", "--max-materials", "3", "--max-draws", "3", "--max-tex", "1024", "--max-vram-mb", "48", "--long-axis", "any"]


def blender(script: Path, *args: str) -> str:
    """Run a Blender script headless at low priority (900 s limit); exit with its output on failure."""
    cmd = ["nice", "-n", "19", "timeout", "900", "blender", "--background", "--factory-startup", "--python-exit-code", "1",
           "--python", str(script), "--", *args]
    p = subprocess.run(cmd, capture_output=True, text=True, check=False, cwd=REPO)
    if p.returncode != 0:
        sys.exit(f"blender failed ({p.returncode}) for {script.name}:\n{p.stdout[-1500:]}\n{p.stderr[-800:]}")
    return p.stdout


def driver(a: argparse.Namespace) -> None:
    """Ship driver: refuse a dirty work dir, then run build, optimize, QA and render stages."""
    work, renders = Path(a.work), Path(a.renders)
    if work.exists() and any(work.iterdir()):
        sys.exit(f"{work} is not empty: rebuild from scratch in a new dir (never reuse an old work dir)")
    work.mkdir(parents=True, exist_ok=True)
    renders.mkdir(parents=True, exist_ok=True)
    polish_out = blender(HERE / "build.py", "--stage", "polish", "--dl", a.dl, "--out", str(work))
    opt: dict[str, Any] = {}
    for line in polish_out.splitlines():
        if line.startswith("OPTIMIZE_RESULT "):
            opt = json.loads(line[len("OPTIMIZE_RESULT ") :])
    blender(HERE / "build.py", "--stage", "finish", "--out", str(work))
    final = work / "burger_final.opt.glb"
    qa = subprocess.run(["node", str(LIB / "qa_glb.mjs"), str(final), *QA_ARGS, "--json"], capture_output=True, text=True,
                        check=False, cwd=REPO)
    print("QA exit", qa.returncode)
    try:
        qa_rep: Any = json.loads(qa.stdout.splitlines()[0])
    except (json.JSONDecodeError, IndexError):
        qa_rep = {"raw_stdout": qa.stdout[-800:]}
    blender(HERE / "ship.py", "--render", str(work), str(renders), a.ref or "-", a.tier)
    data = json.loads((work / "render_data.json").read_text())
    data["optimize"] = {k: opt.get(k) for k in ("method_used", "fallback_reason", "uv_kept", "silhouette_iou", "appearance_delta", "before", "after")}
    data["qa_exit"] = qa.returncode
    data["qa"] = qa_rep
    data["glb_kb"] = round(final.stat().st_size / 1024, 1)
    (HERE / "report.json").write_text(json.dumps(data, indent=1, default=str))
    print("SHIP_DONE qa_exit", qa.returncode, json.dumps({k: qa_rep.get(k) for k in ("tris", "materials", "textures", "kb")}))


def render_mode(work: str, out: str, ref: str, tier: str) -> None:
    """Render mode (inside Blender): render the shipped GLB and score it against the reference photo."""
    import bpy
    from mathutils import Vector

    sys.path.insert(0, str(LIB))
    import appearance
    import fast_preview
    import kitbash
    import lookdev

    kitbash.clean_scene()
    sc = bpy.context.scene
    lookdev.studio(sc, "product", strength=0.45)
    sc.view_settings.view_transform = "AgX"
    # warm key from the upper left, like a diner window; plain light plate underneath
    key = bpy.data.objects.new("key", bpy.data.lights.new("key", "AREA"))
    key.data.size, key.data.energy, key.data.color = 0.5, 7.0, (1.0, 0.93, 0.82)
    key.location = (-0.35, -0.3, 0.45)
    key.rotation_euler = (Vector((0, 0, 0.04)) - key.location).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(key)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.11, depth=0.006, location=(0, 0, -0.003))
    plate = bpy.context.active_object
    plate.name = "plate"
    m = bpy.data.materials.new("plate")
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (0.30, 0.17, 0.09, 1)
    b.inputs["Roughness"].default_value = 0.25
    plate.data.materials.append(m)
    objs = kitbash.import_asset(os.path.join(work, "burger_final.glb"))
    meshes = [o for o in objs if o.type == "MESH"]
    target = Vector((0, 0, 0.042))

    def cam(az: float, el: float, dist: float, lens: float, res: tuple[int, int], tgt: Vector = target) -> None:
        for o in [o for o in bpy.data.objects if o.type == "CAMERA"]:
            bpy.data.objects.remove(o, do_unlink=True)
        c = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
        sc.collection.objects.link(c)
        c.data.lens = lens
        a, e = math.radians(az), math.radians(el)
        c.location = tgt + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
        c.rotation_euler = (tgt - c.location).to_track_quat("-Z", "Y").to_euler()
        sc.camera = c
        sc.render.resolution_x, sc.render.resolution_y = res

    views = {
        "burger_hero": (30, 24, 0.42, 70, (900, 700), target),
        "burger_side": (0, 3, 0.45, 70, (900, 700), target),
        "burger_top": (0, 88, 0.42, 70, (800, 800), target),
        "burger_close": (25, 14, 0.19, 70, (900, 700), Vector((0, 0, 0.05))),
    }
    pngs: list[str] = []
    for name, (az, el, dist, lens, res, tgt) in views.items():
        cam(az, el, dist, lens, res, tgt)
        png = os.path.join(out, name + ".png")
        fast_preview.apply_fast_preview(sc, tier, threads=3)
        fast_preview.timed_render(sc, png, tier)
        pngs.append(png)
    data: dict[str, Any] = {"pngs": pngs}
    if ref != "-":
        # compare the ref photo with a matching side-on view
        cam(0, 10, 0.42, 70, (900, 700), target)
        png = os.path.join(out, "burger_appearance.png")
        fast_preview.apply_fast_preview(sc, tier, threads=3)
        fast_preview.timed_render(sc, png, tier)
        rep = appearance.report(ref, png, mask_model=appearance.visible_mask(sc, meshes))
        data["verdict"] = appearance.verdict(rep)
        data["appearance"] = json.loads(json.dumps(rep, default=lambda o: float(o) if hasattr(o, "__float__") else str(o)))
        try:
            appearance.write_report_png(os.path.join(out, "appearance_report.png"), ref, png, rep)
        except Exception as e:  # noqa: BLE001 - the report image is best-effort
            print("report png failed", e)
    with open(os.path.join(work, "render_data.json"), "w") as f:
        json.dump(data, f, default=str)
    print("RENDER_DONE", pngs)


def main() -> None:
    """Entry point: `--render` runs inside Blender, otherwise the driver runs from plain Python."""
    if "--" in sys.argv and "--render" in sys.argv:
        a = sys.argv[sys.argv.index("--render") + 1 :]
        render_mode(a[0], a[1], a[2], a[3])
        return
    ap = argparse.ArgumentParser()
    ap.add_argument("--dl", required=True)
    ap.add_argument("--work", required=True)
    ap.add_argument("--renders", required=True)
    ap.add_argument("--ref", default="")
    ap.add_argument("--tier", default="draft")
    driver(ap.parse_args())


if __name__ == "__main__":
    main()
