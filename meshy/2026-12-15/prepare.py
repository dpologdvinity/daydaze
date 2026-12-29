"""Make compressed Daydaze copies and test them with the game's GLB loader."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib
import json
import os
import subprocess
import time

from pilot import append, root
from run import read_log

repo = Path("~/git/daydaze")
qa = repo / "art/lib/blender/qa_glb.mjs"
env = {**os.environ, "UV_THREADPOOL_SIZE": "2", "MALLOC_ARENA_MAX": "2"}

def prepare(receipt):
    raw = root / receipt["file"]
    optimized = root / "optimized" / raw.relative_to(root / "models")
    optimized.parent.mkdir(parents=True, exist_ok=True)
    texture_size = "512" if receipt["group"] == "trophies" else "1024"
    if not optimized.exists():
        temp = optimized.with_name(optimized.stem + ".part.glb")
        conversion = subprocess.run(
            ["npx", "--offline", "-y", "@gltf-transform/cli@4.5.1", "optimize",
             str(raw), str(temp), "--compress", "meshopt", "--texture-compress", "webp",
             "--texture-size", texture_size],
            cwd=root, capture_output=True, text=True, env=env, timeout=120,
        )
        if conversion.returncode:
            return {"status": "conversion_failed", "errors": conversion.stderr.strip()[-1200:]}
        temp.replace(optimized)
    checked = subprocess.run(
        ["node", str(qa), str(optimized), "--max-tris", str(receipt["request"]["target_polycount"]),
         "--max-tex", texture_size, "--max-file-mb", "4", "--no-ground", "--json"],
        cwd=repo, capture_output=True, text=True, env=env, timeout=100,
    )
    try:
        details = json.loads(next(line for line in checked.stdout.splitlines() if line.startswith("{")))
        metrics = {field: details[field] for field in (
            "tris", "draws", "materials", "textures", "vramMb", "bboxMeters", "grounded",
            "degenerate", "nan", "missingUv", "warnings", "failures",
        )}
    except (ValueError, KeyError, StopIteration):
        metrics = {"failures": [checked.stderr.strip()[-2000:]]}
    with optimized.open("rb") as file:
        digest = hashlib.file_digest(file, "sha256").hexdigest()
    return {
        "status": "passed" if checked.returncode == 0 and not metrics["failures"] else "needs_review",
        "file": str(optimized.relative_to(root)), "sha256": digest, "bytes": optimized.stat().st_size,
        **metrics,
    }

def main():
    saved = {row["id"] for row in read_log("quality.jsonl")}
    with ThreadPoolExecutor(max_workers=2) as executor:
        while True:
            files = read_log("downloads.jsonl")
            futures = {executor.submit(prepare, row): row for row in files if row["id"] not in saved}
            for future, row in futures.items():
                try:
                    result = future.result()
                except (OSError, subprocess.TimeoutExpired) as error:
                    result = {"status": "conversion_failed", "errors": type(error).__name__}
                append({"id": row["id"], "name": row["name"], **result}, "quality.jsonl")
                saved.add(row["id"])
                print(row["name"], result["status"], result.get("tris"), result.get("bytes"), flush=True)
            if (root / "downloads-complete").exists() and {row["id"] for row in read_log("downloads.jsonl")} <= saved:
                break
            time.sleep(10)

if __name__ == "__main__":
    main()
