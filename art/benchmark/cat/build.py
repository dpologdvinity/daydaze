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

Static path: optimize_model.optimize_to_budget (hero, method auto), which refuses skinned meshes.
Skinned path (the part optimize_to_budget cannot do): per material group, Decimate (collapse) on the mesh
with the Armature modifier and vertex groups kept, fresh UVs, bake_pipeline.bake_high_to_low from the
ORIGINAL mesh at rest pose, keep the armature and all actions, export_glb, then a pose check: the same action
frame on the original and the reduced cat, silhouette IoU from three orthographic views.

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

import bmesh
import bpy
from mathutils.kdtree import KDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402
import export_pipeline  # noqa: E402
import kitbash  # noqa: E402
import optimize_model  # noqa: E402
import ref_match  # noqa: E402
from bake_pipeline import auto_uv, bake_high_to_low, smooth_by_angle  # noqa: E402

LENGTH_M = 0.65  # nose to tail tip; the body (nose to rump) is then about 0.45 m
DL = Path("/tmp/benchmark/cat")
BUDGET = {"tris": 8000, "materials": 3, "tex": 1024, "vram": 48}
# tri targets for the skinned cat (sum with the originals' leftovers must stay under BUDGET["tris"])
TARGETS = {"body": 5600, "eyes": 500, "mouth": 900}
GROUPS = {  # source material name -> group
    "Sphinx_Cat_material": "body", "Eye_Sclera_Iris_GLB": "eyes", "Eye_Cornea_GLB": None,  # cornea (glass shell) is dropped
    "Cat_Teeth": "mouth", "Cat_Tongue_GLB": "mouth", "Cat_Mouth_v6": "mouth",
}
KEEP_UV = {"body": False, "eyes": True, "mouth": False}  # kept collapse-interpolated body UVs smeared dark slivers along seams; mouth/eyes overlap
MAP_SIZE = {"body": 1024, "eyes": 128, "mouth": 256}
MAPS = {"body": ("base", "normal", "orm"), "eyes": ("base",), "mouth": ("base",)}


def tris(o: Any) -> int:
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
def _in_scene(o: Any) -> None:
    if o.name not in bpy.context.scene.objects:
        bpy.context.scene.collection.objects.link(o)


def weld_seam_splits(obj: Any) -> int:
    """Merge vertices at the same position. The glTF importer leaves every UV seam / hard edge split into separate
    vertices, so the source is a pile of disconnected shells; Decimate cannot collapse across shell borders and
    tears the surface into shards (the first version of this benchmark shipped exactly that). Returns verts removed."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    n = len(bm.verts)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.to_mesh(obj.data)
    bm.free()
    return n - len(obj.data.vertices)


def decimate_keep_weights(obj: Any, target: int) -> None:
    """Apply a collapse Decimate to a skinned mesh. Armature modifier and vertex groups stay; weights are interpolated."""
    weld_seam_splits(obj)
    mod = obj.modifiers.new("cat_decimate", "DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = min(1.0, target / max(tris(obj), 1))
    mod.use_collapse_triangulate = True
    # shortcut: Decimate COLLAPSE has no UV delimit (planar only); it interpolates the source UVs, uv_overlap() below decides if they stay usable
    bpy.context.view_layer.objects.active = obj
    with bpy.context.temp_override(object=obj, active_object=obj):
        bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)  # must be first to be applied
        bpy.ops.object.modifier_apply(modifier=mod.name)


def clean_weights(obj: Any) -> None:
    """glTF keeps 4 joints per vertex: limit and renormalize so the exporter does not drop weight silently."""
    bpy.context.view_layer.objects.active = obj
    with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj]):
        bpy.ops.object.mode_set(mode="OBJECT")
        bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
        bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)


def ship_skinned(out: Path) -> dict[str, Any]:
    """Reduce the rigged Sphynx to the hero budget with armature, weights and all 12 actions intact."""
    arm, meshes = common.load_skinned(str(DL / "dl-sphynx"), LENGTH_M)
    for act in bpy.data.actions:
        act.use_fake_user = True  # survive un-assigning the action
    action_names = sorted(a.name for a in bpy.data.actions)
    if arm.animation_data:
        arm.animation_data.action = None
    arm.data.pose_position = "REST"
    for pb in arm.pose.bones:
        pb.location, pb.rotation_quaternion, pb.rotation_euler, pb.scale = (0, 0, 0), (1, 0, 0, 0), (0, 0, 0), (1, 1, 1)
    bpy.context.view_layer.update()
    before_tris = sum(tris(m) for m in meshes)
    by_group: dict[str, list[Any]] = {}
    for m in meshes:
        g = GROUPS[m.material_slots[0].material.name]
        if g:
            by_group.setdefault(g, []).append(m)
    lows: list[Any] = []
    stats: dict[str, Any] = {}
    for g, highs in by_group.items():
        copies = []
        for h in highs:
            c = h.copy()
            c.data = h.data.copy()
            c.name = f"{g}_part"
            _in_scene(c)
            copies.append(c)
        if len(copies) > 1:  # join the mouth parts: same armature modifier, vertex groups merge by name
            with bpy.context.temp_override(object=copies[0], active_object=copies[0], selected_objects=copies):
                bpy.ops.object.join()
        low = copies[0]
        low.name = f"cat_{g}"
        low.data.name = f"cat_{g}"
        decimate_keep_weights(low, TARGETS[g])
        smooth_by_angle(low)
        overlap = optimize_model.uv_overlap(low)
        uv_kept = KEEP_UV[g] and 0 <= overlap < 0.05
        if not uv_kept:
            while low.data.uv_layers:
                low.data.uv_layers.remove(low.data.uv_layers[0])
            auto_uv(low, angle_limit=1.5, island_margin=0.004)  # wide angle limit: few big islands (the default 1.15 gave a mosaic)
        t = bake_high_to_low(highs, low, MAP_SIZE[g], str(out), maps=MAPS[g], name=f"cat_{g}")
        stats[g] = {"uv_kept": uv_kept, "uv_overlap": round(overlap, 4), "high_tris": sum(tris(h) for h in highs), "low_tris": tris(low), "bake": {k: v for k, v in t["stats"].items() if isinstance(v, (int, float))}}
        clean_weights(low)
        lows.append(low)
    # drop the high-poly originals (they are only needed for the bake and the pose check copy below)
    pose_ref = [m for m in meshes]
    glb = out / "cat_skinned.glb"
    info = export_pipeline.export_glb([arm, *lows], str(glb))
    qa = qa_glb(info["optimized"])
    glb_info = glb_summary(info["optimized"])
    rep = {"before_tris": before_tris, "groups": stats, "actions": action_names, "export": info, "qa": qa, "glb": glb_info,
           "after_tris": sum(tris(m) for m in lows)}
    # Pose check on the in-memory objects (original vs reduced), same action and frame.
    rep["pose"] = pose_check(arm, pose_ref, lows, action_names)
    (out / "ship_skinned.json").write_text(json.dumps(rep, indent=1, default=str))
    print("@@SHIP", json.dumps({"qa_pass": qa.get("pass"), "tris": rep["after_tris"], "pose": rep["pose"]}, default=str))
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


def bake_pose(objs: list[Any], tag: str) -> list[Any]:
    """Evaluate the deformed meshes at the current frame into plain static objects (no armature)."""
    dg = bpy.context.evaluated_depsgraph_get()
    out = []
    for o in objs:
        ev = o.evaluated_get(dg)
        me = bpy.data.meshes.new_from_object(ev, depsgraph=dg)
        me.transform(o.matrix_world)
        ob = bpy.data.objects.new(f"{tag}_{o.name}", me)
        out.append(ob)
    return out


def pose_check(arm: Any, highs: list[Any], lows: list[Any], names: list[str]) -> dict[str, Any]:
    """Apply 2 animation frames and compare original vs reduced silhouettes; also look for exploded vertices."""
    arm.data.pose_position = "POSE"
    arm.animation_data_create()
    res: dict[str, Any] = {}
    for h in highs:
        h.hide_viewport = False
    for act_name, frame in (("Cat_Walk", 6), ("Cat_Leap_Jump", 30), ("Cat_Pounce_Attack", 40), (None, 1)):  # None = rest pose baseline
        arm.animation_data.action = bpy.data.actions[act_name] if act_name else None
        if act_name is None:
            arm.data.pose_position = "REST"
        bpy.context.scene.frame_set(frame)
        bpy.context.view_layer.update()
        a = bake_pose([h for h in highs if GROUPS[h.material_slots[0].material.name] == "body"], "hi")
        b = bake_pose([m for m in lows if m.name.startswith("cat_body")], "lo")
        lo_a, hi_a = kitbash.world_bbox(a)
        lo_b, hi_b = kitbash.world_bbox(b)
        ctr, diag = (lo_a + hi_a) / 2, (hi_a - lo_a).length
        res_px = 384
        mmpp = diag * 1.3 * 1000 / res_px
        ious = {}
        for view, (cu, cv) in (("side", (ctr.x, ctr.z)), ("end", (ctr.y, ctr.z)), ("top", (ctr.x, ctr.y))):
            fr = ref_match.Frame(res_px, res_px, mmpp, (res_px / 2 - cu * 1000 / mmpp, res_px / 2 + cv * 1000 / mmpp), view)
            ma, mb = (ref_match.render_silhouette(list(x), fr) for x in (a, b))
            ious[view] = round(float((ma & mb).sum() / max((ma | mb).sum(), 1)), 4)
        # a vertex that left its limb shows up as bbox growth versus the original pose
        grow = float(max(max((hi_b - lo_b)[i] / max((hi_a - lo_a)[i], 1e-9) for i in range(3)), 0))
        # exploded-vertex test: farthest any reduced vertex lies from the original deformed surface vertices, as a share of the body diagonal
        kd = KDTree(sum(len(x.data.vertices) for x in a))
        i = 0
        for x in a:
            for v in x.data.vertices:
                kd.insert(v.co, i)
                i += 1
        kd.balance()
        worst = max(kd.find(v.co)[2] for x in b for v in x.data.vertices)
        res[f"{act_name}@{frame}"] = {"iou": ious, "max_vertex_gap_over_diag": round(worst / diag, 4), "bbox_ratio_low_over_high": round(grow, 3),
                                      "bbox_high_m": [round(v, 3) for v in (hi_a - lo_a)], "bbox_low_m": [round(v, 3) for v in (hi_b - lo_b)]}
        for ob in (*a, *b):
            bpy.data.objects.remove(ob)
    return res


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
