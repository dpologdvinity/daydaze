"""Runs the whole cat chain from the asset ids to the GLBs, QA and renders (plain Python driver, no bpy).

Usage (repo root; needs the Sketchfab key, so use with-env.sh; downloads go to NEW EMPTY dirs under /tmp/benchmark/cat):
  bash scripts/with-env.sh python3 -I art/benchmark/cat/ship.py
Each Blender stage is niced and capped at 900 s, as the benchmark rules ask. Outputs: /tmp/benchmark/cat/ship/*.
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DL = Path("/tmp/benchmark/cat")
ASSETS = {"dl-curious": "sketchfab:c1465490a7c74d48b599e1d68ff990ef", "dl-sphynx": "sketchfab:0b86bde7a8b64fd7a459035b339a790f"}
BUILD = str(ROOT / "art/benchmark/cat/build.py")


def run(cmd: list[str]) -> None:
    """Echo a command and run it (15 minute timeout, raise on failure)."""
    print("+", " ".join(cmd), flush=True)
    subprocess.run(cmd, cwd=ROOT, check=True, timeout=900)


def main() -> None:
    """Download each cat asset, then run the build, QA and render stages."""
    for d, spec in ASSETS.items():
        if not (DL / d / "scene.gltf").exists():  # each download goes to its own new empty dir
            (DL / d).mkdir(parents=True, exist_ok=True)
            run([sys.executable, "-I", "art/lib/blender/acquire.py", "fetch", spec, str(DL / d), "--max-tris", "300000"])
    blender = ["nice", "-n", "19", "blender", "-b", "--factory-startup", "--python-exit-code", "1", "--python", BUILD, "--"]
    run([*blender, "--stage", "ship-static"])
    run([*blender, "--stage", "ship-skinned"])
    run([*blender, "--stage", "render", "--which", "static"])
    run([*blender, "--stage", "render", "--which", "skinned"])
    for g in ("cat_static", "cat_skinned"):  # the documented QA command, hero limits
        run(["node", "art/lib/blender/qa_glb.mjs", str(DL / "ship" / f"{g}.opt.glb"), "--max-tris", "8000", "--max-materials", "3",
             "--max-tex", "1024", "--max-vram-mb", "48", "--no-ground", "--long-axis", "any"])


if __name__ == "__main__":
    main()
