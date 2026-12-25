"""Optimize the original CC-BY Asian street food dish collection.

Run: python3 art/street/pack_asian_dishes.py /path/to/original.glb
"""

import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CLI = os.environ.get("STREET_FOOD_GLTF_CLI")
COMMAND = [CLI] if CLI else ["npx", "-y", "@gltf-transform/cli@4.5.1"]
subprocess.run(
    [
        *COMMAND,
        "optimize",
        sys.argv[1],
        str(ROOT / "public/models/meshy/street/vendor-asian-dishes.glb"),
        "--compress",
        "meshopt",
        "--texture-compress",
        "webp",
        "--texture-size",
        "1024",
        "--simplify",
        "false",
        "--instance",
        "false",
        "--palette",
        "false",
    ],
    check=True,
)
