"""Benchmark #12: domestic cat, DOWNLOAD path, static AND skinned (Blender 5.3, headless).

Two downloads (both CC-BY 4.0, searched with decide.py / acquire.py search_keyed, 2026-12-04):

  A. static tabby   "Curious Cat 3d model free" by iRahulRajput (CC-BY-4.0)
     https://sketchfab.com/3d-models/curious-cat-3d-model-free-c1465490a7c74d48b599e1d68ff990ef
     214k tris, 1 material with 4k base + normal + ORM, walking pose, no rig. Realistic tabby-and-white.
     Credit: This work is based on "Curious Cat 3d model free" by iRahulRajput, licensed CC-BY-4.0.
  B. skinned        "Sphynx Cat - Rigged & Animated (10 Anims)" by Animal Animator (CC-BY-4.0)
     https://sketchfab.com/3d-models/sphynx-cat-rigged-animated-10-anims-0b86bde7a8b64fd7a459035b339a790f
     43k tris, 108 bones, 12 actions (Idle, Walk, Trot, Run ...), 6 materials. Hairless, so not a tabby.
     Credit: This work is based on "Sphynx Cat - Rigged & Animated (10 Anims)" by Animal Animator, licensed CC-BY-4.0.

Chain (repo root; fetch needs keys, so it goes through with-env.sh; each download in its own new empty dir):
  bash scripts/with-env.sh python3 -I art/lib/blender/acquire.py fetch sketchfab:c1465490a7c74d48b599e1d68ff990ef /tmp/benchmark/cat/dl-curious --max-tris 300000
  bash scripts/with-env.sh python3 -I art/lib/blender/acquire.py fetch sketchfab:0b86bde7a8b64fd7a459035b339a790f /tmp/benchmark/cat/dl-sphynx --max-tris 300000
  nice -n 19 blender -b --factory-startup --python-exit-code 1 --python art/benchmark/cat/build.py -- --stage ship-static
  nice -n 19 blender -b --factory-startup --python-exit-code 1 --python art/benchmark/cat/build.py -- --stage ship-skinned
  nice -n 19 blender -b --factory-startup --python-exit-code 1 --python art/benchmark/cat/build.py -- --stage render --which static|skinned
(`ship.py` runs the whole chain from the downloads to report.json.)

Static path: optimize_model.optimize_to_budget (hero, method auto).
Skinned path: the same call with the armature and its skinned meshes (supported since the blender-gaps-5 toolkit
work): welded seam splits, collapse with the Armature modifier and vertex groups kept, fresh UVs, bake from the
ORIGINAL mesh at rest pose, armature and all actions exported, and a pose check (silhouette IoU original vs
reduced at rest and in three actions) in the result.

Units: meters, Z up, nose toward -Y, origin at ground center, longest extent (nose to tail tip) 0.65 m
(body nose to rump is about 0.45 m).
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402
import kitbash  # noqa: E402
import optimize_model  # noqa: E402

LENGTH_M = 0.65  # nose to tail tip; the body (nose to rump) is then about 0.45 m
# Scratch root for downloads and outputs (outside the repo, never committed).
DL = Path("/tmp/benchmark/cat")
# Hero-asset limits: triangles, materials, texture px, VRAM in MB.
BUDGET = {"tris": 8000, "materials": 3, "tex": 1024, "vram": 48}
GROUPS = {  # source material name -> group
    "Sphinx_Cat_material": "body", "Eye_Sclera_Iris_GLB": "eyes", "Eye_Cornea_GLB": None,  # cornea (glass shell) is dropped
    "Cat_Teeth": "mouth", "Cat_Tongue_GLB": "mouth", "Cat_Mouth_v6": "mouth",
}


def tris(o: Any) -> int:
    """Triangle count of a mesh object."""
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


# ------------------------------------------------------------------ static
def ship_static(out: Path) -> dict[str, Any]:
    """Normalize the 214k-tri tabby, run optimize_to_budget (hero, auto) and return its result."""
    meshes = common.load_static(str(DL / "dl-curious"), LENGTH_M, long_axis="Y")
    before = kitbash.report(meshes)
    res = optimize_model.optimize_to_budget(meshes, budget="hero", out_dir=str(out), name="cat_static", method="auto", max_input_tris=300_000)
    rep = {"before": before, "optimize": res}
    (out / "ship_static.json").write_text(json.dumps(rep, indent=1, default=str))
    print("@@SHIP", json.dumps({k: res.get(k) for k in ("pass", "before", "after", "silhouette_iou", "method_used")}, default=str))
    return rep


# ------------------------------------------------------------------ skinned
def ship_skinned(out: Path) -> dict[str, Any]:
    """Reduce the rigged Sphynx to the hero budget with armature, weights and all 12 actions intact.

    Uses the supported path, ``optimize_to_budget`` on the armature plus its skinned meshes (it welds the importer's
    seam-split vertices, collapses with the Armature modifier and vertex groups kept, bakes from the original at rest
    pose, exports skins and animations and compares original vs reduced silhouettes at rest and in three actions).
    The cornea (a glass shell) is dropped first; the mouth's three materials merge into one atlas to fit 3 materials.
    """
    arm, meshes = common.load_skinned(str(DL / "dl-sphynx"), LENGTH_M)
    keep = [m for m in meshes if GROUPS[m.material_slots[0].material.name]]
    for m in meshes:
        if m not in keep:
            bpy.data.objects.remove(m)
    res = optimize_model.optimize_to_budget([arm, *keep], budget="hero", out_dir=str(out), name="cat_skinned",
                                            max_tris=BUDGET["tris"], max_materials=BUDGET["materials"], atlas=1024)
    qa = qa_glb(res["glb"])  # the documented standalone QA command, hero limits
    rep = {"before_tris": res["before"]["tris"], "after_tris": res["after"]["tris"], "optimize": res, "qa": qa,
           "glb": glb_summary(res["glb"]), "pose": res["skinned"]["pose_iou"]}
    (out / "ship_skinned.json").write_text(json.dumps(rep, indent=1, default=str))
    print("@@SHIP", json.dumps({"qa_pass": qa.get("pass"), "tris": rep["after_tris"], "pose": rep["pose"], "glb": rep["glb"]}, default=str))
    return rep


def qa_glb(glb: str) -> dict[str, Any]:
    """Documented QA command: qa_glb.mjs with the hero limits and --long-axis any."""
    cmd = ["node", str(common.ROOT / "art/lib/blender/qa_glb.mjs"), glb, "--json", "--max-tris", str(BUDGET["tris"]),
           "--max-materials", str(BUDGET["materials"]), "--max-tex", str(BUDGET["tex"]), "--max-vram-mb", str(BUDGET["vram"]),
           "--no-ground", "--long-axis", "any"]
    r = subprocess.run(cmd, cwd=common.ROOT, capture_output=True, text=True, check=False, timeout=300)
    rep: dict[str, Any] = json.loads(r.stdout.splitlines()[0]) if r.stdout.strip() else {"stderr": r.stderr[-400:]}
    rep["pass"] = r.returncode == 0
    return rep


def glb_summary(glb: str) -> dict[str, Any]:
    """Skins, joints, animations and meshes actually present in the exported GLB (the JSON chunk)."""
    data = Path(glb).read_bytes()
    n = int.from_bytes(data[12:16], "little")
    j = json.loads(data[20 : 20 + n])
    return {"skins": len(j.get("skins", [])), "joints": [len(s["joints"]) for s in j.get("skins", [])],
            "animations": [a.get("name") for a in j.get("animations", [])], "meshes": len(j.get("meshes", [])),
            "materials": len(j.get("materials", [])), "extensions": j.get("extensionsUsed", [])}


# ------------------------------------------------------------------ render
def render(which: str, out: Path, quality: str) -> None:
    """Before/after studio renders of the normalized download and the shipped GLB; skinned also gets a posed frame."""
    if which == "static":
        meshes = common.load_static(str(DL / "dl-curious"), LENGTH_M, long_axis="Y")
        common.render_views(meshes, "static_before", out, quality)
        for o in meshes:
            bpy.data.objects.remove(o)
        bpy.ops.import_scene.gltf(filepath=str(out / "cat_static.opt.glb"))
        common.render_views(common.meshes_of(), "static_after", out, quality)
        return
    arm, meshes = common.load_skinned(str(DL / "dl-sphynx"), LENGTH_M)
    common.render_views(meshes, "skinned_before", out, quality)
    kitbash.clean_scene()
    bpy.ops.import_scene.gltf(filepath=str(out / "cat_skinned.opt.glb"))
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    print("@@AFTER_ACTIONS", sorted(a.name for a in bpy.data.actions))
    ms = [m for m in common.meshes_of() if m.vertex_groups]  # not the importer's bone-shape icosphere
    arm.animation_data_create()
    arm.animation_data.action = bpy.data.actions["Cat_Idle"]
    bpy.context.scene.frame_set(1)
    common.render_views(ms, "skinned_after", out, quality)
    arm.animation_data.action = bpy.data.actions["Cat_Walk"]
    bpy.context.scene.frame_set(6)
    bpy.context.view_layer.update()
    common.render_views(ms, "skinned_posed", out, quality, views={"posed": (90.0, 5.0, 1.0, 0)})


def main() -> None:
    """Entry point: --stage ship-static, ship-skinned or render."""
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=("ship-static", "ship-skinned", "render"), required=True)
    ap.add_argument("--which", choices=("static", "skinned"), default="skinned")
    ap.add_argument("--out", default=str(DL / "ship"))
    ap.add_argument("--quality", default="draft")
    a = ap.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    if a.stage != "render":
        kitbash.clean_scene()
    if a.stage == "ship-static":
        ship_static(out)
    elif a.stage == "ship-skinned":
        ship_skinned(out)
    else:
        render(a.which, out, a.quality)


main()
