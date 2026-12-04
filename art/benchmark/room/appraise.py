"""Appearance report of the room renders against a Wikimedia Commons interior photo (runs inside Blender for appearance.py).

    blender --background --factory-startup --python art/benchmark/room/appraise.py -- --out <render dir> --ref <ref dir>

Whole-frame masks (the subject is the whole room). Writes `<out>/appearance.json` with the palette delta, ratios and the verdict
hints for the entry view (closest in framing to the reference photo), plus a side-by-side PNG.
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "lib", "blender"))
import appearance  # noqa: E402


def main() -> None:
    """CLI entry."""
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--ref", required=True)
    a = ap.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    ref = sorted(glob.glob(os.path.join(a.ref, "*.jpg")))[0]
    res: dict[str, object] = {"ref": os.path.basename(ref)}
    for view in ("entry", "sofa", "window"):
        png = os.path.join(a.out, f"room_{view}.png")
        rep = appearance.report(ref, png, mask_ref=np.ones(appearance._load(ref)[0].shape[:2], bool), mask_model=np.ones(appearance._load(png)[0].shape[:2], bool))
        res[view] = {"palette_delta": rep["palette"].get("delta"), "ratios": {k: round(float(v), 3) for k, v in rep["ratios"].items()},
                     "verdict": appearance.verdict(rep)}
    with open(os.path.join(a.out, "appearance.json"), "w", encoding="utf-8") as f:
        json.dump(res, f, indent=2, default=str)
    print("APPEARANCE", json.dumps(res, default=str)[:800])


if __name__ == "__main__":
    main()
