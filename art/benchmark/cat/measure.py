"""Ledger rows and appearance report for the cat benchmark (plain Python in Blender: appearance.py needs bpy's numpy).

Usage:
  bash scripts/with-env.sh python3 -I art/benchmark/cat/measure.py ledger      (needs the Sketchfab key to resolve the assets)
  blender -b --factory-startup --python art/benchmark/cat/measure.py -- appearance <ref photo> <render png> <name>
Nothing is written to docs/assets.md or credits.ts: no cat ships yet.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "art" / "lib" / "blender"))

SPECS = {"static": "sketchfab:c1465490a7c74d48b599e1d68ff990ef", "skinned": "sketchfab:0b86bde7a8b64fd7a459035b339a790f"}


def ledger() -> dict[str, dict[str, str]]:
    """License ledger rows for the cat assets, from acquire."""
    import acquire

    return {k: acquire.license_row(acquire.get_asset(v), "domestic cat pet / NPC (benchmark only, not shipped)") for k, v in SPECS.items()}


def appearance(ref: str, render: str, name: str) -> dict[str, object]:
    """Appearance report of a render against a reference photo, with its verdict."""
    import appearance as ap

    rep = ap.report(ref, render)
    return {"name": name, "palette_delta": rep["palette"].get("delta"), "notes": rep["palette"].get("notes"), "ratios": rep["ratios"],
            "verdict": ap.verdict(rep), "warnings": rep["warnings"]}


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    if args[0] == "ledger":
        print(json.dumps(ledger(), indent=1))
    else:
        print("@@APPEARANCE", json.dumps(appearance(args[1], args[2], args[3]), default=str))
