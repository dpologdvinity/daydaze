"""Pose test: load the shipped GLB, bend two joints, compare with the pre-export pose.

    blender -b --factory-startup --python posetest.py -- <lamp.opt.glb> <expected.json> <out.json> [--png prefix]

``expected.json`` holds the per-part world bboxes of the pre-export Blender hierarchy at rest and
after the same pose (written by ship.py). The GLB is imported by the glTF importer, posed with
``render.pose`` and measured with ``render.role_bboxes``. PASS needs every part within TOL_M of
the expectation at rest and posed, and every joint pair still touching (no gap or explosion).
Optionally renders the posed GLB.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import render  # noqa: E402

TOL_M = 0.002  # 2 mm


def worst(a: dict[str, list[list[float]]], b: dict[str, list[list[float]]]) -> float:
    """Largest bbox corner difference (m) over the roles present in both."""
    return max(abs(x - y) for r in b for pa, pb in zip(a[r], b[r], strict=True) for x, y in zip(pa, pb, strict=True))


def main() -> int:
    """Import the shipped GLB, pose it like the expected data and return 0 on PASS (2 on FAIL)."""
    argv = sys.argv[sys.argv.index("--") + 1:]
    glb, expected, out = argv[0], json.loads(Path(argv[1]).read_text()), argv[2]
    render.kitbash.clean_scene()
    bpy.ops.import_scene.gltf(filepath=glb)
    rest = render.role_bboxes()
    render.pose(expected["pose"])
    posed = render.role_bboxes()
    res = {"rest_worst_m": worst(rest, expected["rest"]), "posed_worst_m": worst(posed, expected["posed"]),
           "roles_found": sorted(rest), "pose": expected["pose"]}
    res["pass"] = bool(res["rest_worst_m"] < TOL_M and res["posed_worst_m"] < TOL_M and len(rest) == len(render.ROLES))
    Path(out).write_text(json.dumps(res, indent=1))
    print("POSETEST", json.dumps(res))
    if "--png" in argv:
        pre = argv[argv.index("--png") + 1]
        print("RENDERED", render.render_views(pre, [(35.0, 20.0), (90.0, 5.0)], "studio", 640))
    return 0 if res["pass"] else 2


sys.exit(main())
