"""Ship the articulated desk lamp end to end: asset id -> game-ready GLB -> QA -> pose test.

    bash scripts/with-env.sh blender -b --factory-startup --python art/benchmark/lamp/ship.py -- <out_dir> [--src <dir with scene.gltf>]

Source: "Anglepoise Lamp" by Evawarrive, CC-BY 4.0, https://sketchfab.com/3d-models/anglepoise-lamp-3cb8bc24e7f34ab8be795909a2e65ec1
Without ``--src`` the model is fetched with ``acquire.fetch`` (needs the Sketchfab key from .env, hence with-env.sh)
into ``<out_dir>/download`` (a NEW directory; it is untrusted data and is only read by the glTF importer).

Steps: fetch, ``build.build`` (parts, reduction, materials, joint-origin hierarchy), expected pose bboxes,
``export_pipeline.export_glb`` (-> lamp.opt.glb), ``qa_glb.mjs``, the GLB JSON checks (named nodes, hierarchy,
KHR_materials_emissive_strength), and ``posetest.py`` in a second Blender. Writes ``<out_dir>/ship.json``
and exits 2 when any check fails.
"""

from __future__ import annotations

import json
import struct
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(HERE), str(ROOT / "art/lib/blender")]
import acquire  # noqa: E402
import export_pipeline  # noqa: E402

import build  # noqa: E402
import render  # noqa: E402

# Sketchfab asset id of the source lamp.
SPEC = "sketchfab:3cb8bc24e7f34ab8be795909a2e65ec1"
POSE = "lower_arm=X:-30,upper_arm=X:30"  # two joints bent by 30 degrees
UNPOSE = "lower_arm=X:30,upper_arm=X:-30"  # back to rest before export
# Game budget for the lamp: triangles and materials.
MAX_TRIS, MAX_MATS = 4000, 3


def glb_json(path: str) -> dict:
    """The JSON chunk of a .glb (no dependencies)."""
    b = Path(path).read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20:20 + n])


def check_glb(path: str) -> dict:
    """Hierarchy, names and emissive extension as a game would read them."""
    g = glb_json(path)
    nodes = g["nodes"]
    names = {n.get("name") for n in nodes}
    parent = {c: i for i, n in enumerate(nodes) for c in n.get("children", [])}

    def named_parent(i: int) -> str | None:
        while i in parent and not nodes[parent[i]].get("name"):
            i = parent[i]
        return nodes[parent[i]]["name"] if i in parent else None

    chain = {n["name"]: named_parent(i) for i, n in enumerate(nodes) if n.get("name")}
    want = {"lamp_base": None, "lower_arm": "lamp_base", "upper_arm": "lower_arm", "head": "upper_arm", "bulb": "head"}
    emissive = [m["name"] for m in g["materials"] if "KHR_materials_emissive_strength" in m.get("extensions", {})]
    return {"named_nodes": sorted(n for n in names if n), "parent_of": chain, "hierarchy_ok": chain == want,
            "emissive_strength_materials": emissive, "extensions": g.get("extensionsUsed", []),
            "joint_nodes_unscaled": [n["name"] for n in nodes if n.get("name") in want and n.get("children") and "scale" not in n]}


def main() -> int:
    """Fetch (or take --src), build, QA and write the lamp GLB into the out dir."""
    argv = sys.argv[sys.argv.index("--") + 1:]
    out = Path(argv[0])
    out.mkdir(parents=True, exist_ok=True)
    if "--src" in argv:
        src = Path(argv[argv.index("--src") + 1])
    else:
        src = out / "download"
        asset = acquire.get_asset(SPEC)
        acquire.fetch(asset, src)
    lamp = build.build(str(src / "scene.gltf"))

    rest = render.role_bboxes()
    render.pose(POSE)
    posed = render.role_bboxes()
    render.pose(UNPOSE)
    (out / "expected.json").write_text(json.dumps({"pose": POSE, "rest": rest, "posed": posed}, indent=1))

    glb = str(out / "lamp.glb")
    info = export_pipeline.export_glb(lamp.parts, glb)
    opt = info["optimized"]
    qa = subprocess.run(["node", str(ROOT / "art/lib/blender/qa_glb.mjs"), opt, "--json", "--max-tris", str(MAX_TRIS),
                         "--max-materials", str(MAX_MATS), "--long-axis", "any"], capture_output=True, text=True, check=False)
    print(qa.stdout[-1500:])
    pt = subprocess.run(["nice", "-n", "19", "blender", "-b", "--factory-startup", "--python-exit-code", "1", "--python",
                         str(HERE / "posetest.py"), "--", opt, str(out / "expected.json"), str(out / "posetest.json"),
                         "--png", str(out / "posed")], capture_output=True, text=True, check=False)
    print(pt.stdout[-800:])
    rep = {"asset": SPEC, "stats": lamp.stats, "joints_m": {k: [round(x, 4) for x in v] for k, v in lamp.joints.items()},
           "raw_kb": info["raw_kb"], "opt_kb": info["opt_kb"], "glb_checks": check_glb(opt), "qa_exit": qa.returncode,
           "posetest": json.loads((out / "posetest.json").read_text()) if (out / "posetest.json").exists() else None}
    try:
        rep["qa"] = json.loads(qa.stdout.splitlines()[0])  # first line is the JSON, the last is "QA PASS"
    except json.JSONDecodeError:
        rep["qa"] = qa.stdout[-500:]
    (out / "ship.json").write_text(json.dumps(rep, indent=1, default=str))
    ok = qa.returncode == 0 and rep["glb_checks"]["hierarchy_ok"] and bool(rep["glb_checks"]["emissive_strength_materials"]) \
        and pt.returncode == 0
    print("@@SHIP", "PASS" if ok else "FAIL", opt)
    return 0 if ok else 2


sys.exit(main())
