"""Pack Sketchfab food displays and individual food models at two distances.

Run with Python 3 and a directory of archived Sketchfab ZIPs:
    nice -n 19 python3 art/street/pack_vendor_market.py /path/to/source-zips
STREET_FOOD_GLTF_CLI optionally points to glTF Transform 4.5.1.
Pass --distance-only to regenerate twins from the existing close models.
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
# (output name, source ZIP stem, near simplify ratio, far simplify ratio); a ratio of 1 keeps full geometry
MODELS = [
    ("vendor-donuts", "assorted-glazed-donuts-for-sweet-cravings", 1, 0.45),
    ("vendor-bento", "free-japanese-bento-box-3d-food-model", 1, 0.06),
    ("vendor-bread-rack", "cute-bakery-bread-display-rack-3d-model", 1, 0.35),
    ("vendor-bakery-case", "bakery-display-case-3d-model", 1, 0.12),
    ("vendor-vegetable-rack", "rustic-vegetable-display-rack-3d-model", 1, 0.12),
    (
        "vendor-market-scan",
        "asian-wet-market-barbecue-street-food-stall-scan",
        1,
        0.065,
    ),
    ("vendor-fruit-crate", "3d-wooden-fruit-crate-rapid-assets", 0.035, 0.08),
]


def cost(path):
    """Triangle count of a GLB's primitives, read from its JSON chunk."""
    with path.open("rb") as f:
        f.read(12)
        n, _ = struct.unpack("<II", f.read(8))
        d = json.loads(f.read(n))
    ps = [p for m in d["meshes"] for p in m["primitives"]]
    return sum(d["accessors"][p["indices"]]["count"] // 3 for p in ps), len(ps)


def pack(src, dst, ratio, size, error):
    """Run gltf-transform optimize on src into dst at the given simplify ratio, texture size and error."""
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
        if "--distance-only" not in sys.argv:
            with ZipFile(SOURCE / f"{stem}.zip") as archive:
                src.write_bytes(
                    archive.read(
                        next(
                            x for x in archive.namelist() if x.lower().endswith(".glb")
                        )
                    )
                )
            pack(src, hi, near, 1024, 0.03 if near < 1 else 0.001)
        print(name, "high", cost(hi), flush=True)
        # Complex food displays need enough geometry to retain individual
        # ingredients and their UVs even when viewed on the Performance tier.
        pack(hi, lo, far, 512, 0.08)
        print(name, "low", cost(lo), flush=True)
