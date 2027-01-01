"""Ship stage of the living-room benchmark: fetch, optimize, build the scene, QA, appearance, report.json.

Plain Python (not Blender); run it through with-env.sh so the keyed sources resolve:

    bash scripts/with-env.sh python3 art/benchmark/room/ship.py [--work /tmp/benchmark/room] [--tier review] [--fresh]

Steps (each skipped when its output exists, except the scene build, which ALWAYS starts from scratch):
  1. fetch the downloads into NEW EMPTY dirs under --work (acquire.py), 2. optimize sofa / coffee table / bookshelf with
  optimize_model.py (method collapse: `auto` hung for 15 min on two of them, see SKILL_GAPS.md), 3. check the earlier
  benchmark GLBs exist (rebuild them with their own ship.py if not), 4. build.py in Blender (scene, renders, GLB),
  5. qa_glb.mjs with the scene limits, 6. appraise.py (appearance report vs a Commons photo), 7. report.json + ledger rows.
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import subprocess
import sys
from typing import Any

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
LIB = os.path.join(REPO, "art", "lib", "blender")
sys.path.insert(0, LIB)
import acquire  # noqa: E402

# dir name -> (asset spec, fetch args, used-for text for the ledger row)
DOWNLOADS: dict[str, tuple[str, list[str], str]] = {
    "sofa": ("sketchfab:e106818c22574e16aebbd7d2ce4d2599", [], "Living-room benchmark: sofa"),
    "ctable": ("sketchfab:0f6a390be49a45b08cd8cc4d2c75df68", [], "Living-room benchmark: coffee table"),
    "shelf": ("sketchfab:b9a35b30b535460f9b7648dab984b40e", [], "Living-room benchmark: bookshelf"),
    "lamp": ("polypizza:8LiDIfXVLi", [], "Living-room benchmark: floor lamp"),
    "desk": ("polyhaven:WoodenTable_01", ["1k", "gltf"], "Living-room benchmark: desk"),
    "desk2": ("polyhaven:WoodenTable_02", ["1k", "gltf"], "Living-room benchmark: side table"),
    "floor": ("ambientcg:WoodFloor051", ["1k"], "Living-room benchmark: floor texture"),
    "wall": ("ambientcg:PaintedPlaster017", ["1k"], "Living-room benchmark: wall texture"),
    "rug": ("ambientcg:Fabric087", ["1k"], "Living-room benchmark: rug and cushion weave"),
}
# optimized pieces: dir -> extra optimize_model args (all use the `large` budget, 512 px maps except the sofa)
OPTIMIZE: dict[str, list[str]] = {
    "sofa": ["--length", "2.1", "--long-axis", "X", "--atlas", "1024"],
    "ctable": ["--length", "1.1", "--long-axis", "any", "--atlas", "512"],
    "shelf": ["--height", "1.9", "--atlas", "512"],
}
# Wikimedia Commons interior photo used for the appearance check (never committed).
REF_TITLE = "File:Modern living room with stylish furniture and a view of the outdoors in a cozy apartment setting.jpg"
EARLIER = {
    "chair": "/tmp/benchmark/chair/work/chair.opt.glb",
    "plant": "/tmp/benchmark/plant/work/shipped/plant_lod0.opt.glb",
    "mug": "/tmp/benchmark/mug/ship/mug.opt.glb",
    "watch": "/tmp/benchmark/watch/ship1k/watch.opt.glb",
    "cat": "/tmp/benchmark/cat/ship/cat_static.opt.glb",
}
# scene limits proposed for the low tier: AGENTS.md gives 250 draw calls / 600k tris / 4 lights; VRAM per asset is 48 MB,
# the scene gets 96 MB (a mid phone's texture budget for one room, everything else streamed out)
SCENE_QA = ["--scene", "--long-axis", "any", "--no-ground"]  # --scene: 250 draws, 600k tris, 40 materials, 96 MB, 1k maps


def run(cmd: list[str], log: str, timeout: int = 1800) -> int:
    """Run `cmd` at nice 19 writing stdout+stderr to `log`; returns the exit code (124 on timeout)."""
    with open(log, "w", encoding="utf-8") as f:
        try:
            return subprocess.run(["nice", "-n", "19", *cmd], stdout=f, stderr=subprocess.STDOUT, check=False, timeout=timeout).returncode
        except subprocess.TimeoutExpired:
            return 124


def blender(script: str, args: list[str], log: str, timeout: int = 1800) -> int:
    """Headless Blender running `script` with `args` after `--`."""
    return run(["blender", "--background", "--factory-startup", "--python-exit-code", "1", "--python", script, "--", *args], log, timeout)


def fetch_all(work: str) -> dict[str, Any]:
    """Fetch every missing download (a dir is never reused) and return the ledger rows."""
    rows: dict[str, Any] = {}
    for name, (spec, extra, used) in DOWNLOADS.items():
        dest = os.path.join(work, name)
        if not os.path.isdir(dest) or not os.listdir(dest):
            src, _, aid = spec.partition(":")
            files = acquire.fetch(acquire.get_asset(spec), dest, *extra) if extra else acquire.fetch(acquire.get_asset(spec), dest)
            print("fetched", spec, len(files) if files else "")
        row = acquire.license_row(acquire.get_asset(spec), used)
        rows[spec] = row
    return rows


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", default="/tmp/benchmark/room")
    ap.add_argument("--tier", default="review", choices=["draft", "review", "final"])
    ap.add_argument("--fresh", action="store_true", help="re-run optimize_model for the downloads even when its output exists")
    a = ap.parse_args()
    work = a.work
    os.makedirs(work, exist_ok=True)
    ledger = fetch_all(work)
    ref_dir = os.path.join(work, "ref")
    if not glob.glob(os.path.join(ref_dir, "*.jpg")):  # CC BY 2.0 interior photo by Shixart1985 (Wikimedia Commons), never committed
        os.makedirs(ref_dir, exist_ok=True)
        subprocess.run(["python3", "-I", os.path.join(LIB, "commons.py"), "thumb", REF_TITLE, "1280", ref_dir], check=True)
    missing = [k for k, p in EARLIER.items() if not os.path.isfile(p)]
    if missing:
        print("missing earlier GLBs, rebuild with art/benchmark/<task>/ship.py:", missing)
        return 2
    src_of = {"sofa": "sofa/scene.gltf", "ctable": "ctable/scene.gltf", "shelf": "shelf/scene.gltf"}
    for name, extra in OPTIMIZE.items():
        out = os.path.join(work, "opt", name, f"{name}.opt.glb")
        if os.path.isfile(out) and not a.fresh:
            continue
        rc = blender(os.path.join(LIB, "optimize_model.py"),
                     ["--in", os.path.join(work, src_of[name]), "--budget", "large", "--out", os.path.dirname(out), "--name", name,
                      "--max-materials", "2", "--method", "collapse", *extra], os.path.join(work, f"opt_{name}.log"), 900)
        if rc != 0:
            print("optimize failed", name, rc)
            return 2
    out_dir = os.path.join(work, "out")
    os.makedirs(out_dir, exist_ok=True)
    for f in os.listdir(out_dir):  # never reuse a previous export or render
        os.remove(os.path.join(out_dir, f))
    rc = blender(os.path.join(HERE, "build.py"), ["--work", work, "--out", out_dir, "--tier", a.tier], os.path.join(work, "build.log"), 3600)
    if rc != 0:
        print("build failed", rc, "see", os.path.join(work, "build.log"))
        return 2
    glb = os.path.join(out_dir, "room.opt.glb")
    qa = subprocess.run(["node", os.path.join(LIB, "qa_glb.mjs"), glb, "--json", *SCENE_QA], capture_output=True, text=True, check=False)
    qa_json, _ = json.JSONDecoder().raw_decode(qa.stdout[qa.stdout.index("{"):])
    qa_json["exit"] = qa.returncode
    qa_json["nodes"] = len(qa_json["nodes"])  # the full node tree stays out of report.json
    qa_json["textures"] = len(qa_json["textures"])
    rc = blender(os.path.join(HERE, "appraise.py"), ["--out", out_dir, "--ref", os.path.join(work, "ref")], os.path.join(work, "appraise.log"), 600)
    with open(os.path.join(out_dir, "build_info.json"), encoding="utf-8") as f:
        info = json.load(f)
    appr_path = os.path.join(out_dir, "appearance.json")
    appr = json.load(open(appr_path, encoding="utf-8")) if os.path.isfile(appr_path) else {"error": f"appraise exit {rc}"}
    report = {"task": "living room", "tier": a.tier, "qa": qa_json, "qa_cmd": "node art/lib/blender/qa_glb.mjs room.opt.glb " + " ".join(SCENE_QA),
              "build": info, "appearance": appr, "ledger": ledger}
    with open(os.path.join(HERE, "report.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print("QA exit", qa.returncode, {k: qa_json[k] for k in ("tris", "draws", "materials", "vramMb", "kb")}, qa_json["failures"])
    return 0 if qa.returncode == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
