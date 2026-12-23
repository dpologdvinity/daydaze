"""Pack Sketchfab food displays and individual food models at two distances.

Run with Python 3 and a directory of archived Sketchfab ZIPs:
    nice -n 19 python3 art/street/pack_vendor_market.py /path/to/source-zips
STREET_FOOD_GLTF_CLI optionally points to glTF Transform 4.5.1.
"""

import json
import os
import struct
import subprocess
import sys
from tempfile import TemporaryDirectory
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
SOURCE = Path(sys.argv[1])
DEST = ROOT / "public/models/meshy/street"
CLI = os.environ.get("STREET_FOOD_GLTF_CLI")
COMMAND = [CLI] if CLI else ["npx", "-y", "@gltf-transform/cli@4.5.1"]
REDUCER = ROOT / "art/street/reduce_food_lod.mjs"
MODELS = [
    ("vendor-donuts", "assorted-glazed-donuts-for-sweet-cravings", 1, 0.25),
    ("vendor-bento", "free-japanese-bento-box-3d-food-model", 1, 0.035),
    ("vendor-bread-rack", "cute-bakery-bread-display-rack-3d-model", 1, 0.07),
    ("vendor-bakery-case", "bakery-display-case-3d-model", 1, 0.025),
    ("vendor-vegetable-rack", "rustic-vegetable-display-rack-3d-model", 1, 0.025),
    (
        "vendor-market-scan",
        "asian-wet-market-barbecue-street-food-stall-scan",
        1,
        0.015,
    ),
    ("vendor-fruit-crate", "3d-wooden-fruit-crate-rapid-assets", 0.035, 0.025),
]


def cost(path):
    with path.open("rb") as f:
        f.read(12)
        n, _ = struct.unpack("<II", f.read(8))
        d = json.loads(f.read(n))
    ps = [p for m in d["meshes"] for p in m["primitives"]]
    return sum(d["accessors"][p["indices"]]["count"] // 3 for p in ps), len(ps)


def pack(src, dst, ratio, size, error):
    subprocess.run(
        [
            *COMMAND,
            "optimize",
            str(src),
            str(dst),
            "--compress",
            "meshopt",
            "--texture-compress",
            "webp",
            "--texture-size",
            str(size),
            "--instance",
            "false",
            "--palette",
            "false",
            "--simplify",
            str(ratio < 1).lower(),
            "--simplify-ratio",
            str(ratio),
            "--simplify-error",
            str(error),
        ],
        check=True,
    )


# Most near models retain the source geometry. The fruit crate alone has
# 1.47 million triangles, so reduce it to a more practical close model.
with TemporaryDirectory(prefix="daydaze-market-food-") as directory:
    temp = Path(directory)
    for name, stem, near, far in MODELS:
        src = temp / "source.glb"
        hi = DEST / f"{name}.glb"
        lo = DEST / f"{name}-lo.glb"
        with ZipFile(SOURCE / f"{stem}.zip") as archive:
            src.write_bytes(
                archive.read(
                    next(x for x in archive.namelist() if x.lower().endswith(".glb"))
                )
            )
        pack(src, hi, near, 1024, 0.03 if near < 1 else 0.001)
        print(name, "high", cost(hi), flush=True)
        pack(hi, lo, far, 256, 0.18)
        if cost(lo)[0] > 1600:
            reduced = temp / "reduced.glb"
            if CLI:
                command = ["node", str(REDUCER), CLI, str(lo), str(reduced)]
            else:
                command = [
                    "npm",
                    "exec",
                    "--package=@gltf-transform/cli@4.5.1",
                    "--",
                    "sh",
                    "-c",
                    'node "$1" "$(command -v gltf-transform)" "$2" "$3"',
                    "sh",
                    str(REDUCER),
                    str(lo),
                    str(reduced),
                ]
            subprocess.run(command, check=True, cwd=ROOT)
            reduced.replace(lo)
        print(name, "low", cost(lo), flush=True)
