"""Benchmark: mature oak tree (leaf-card canopy), DOWNLOADED then adapted for the game.

Source:  "Oak tree 3d model free" by iGauravRajput, Sketchfab uid
         5d282484e7df4894958e4dfbaccb9d84, license CC-BY 4.0 (credit the author),
         https://sketchfab.com/3d-models/oak-tree-3d-model-free-5d282484e7df4894958e4dfbaccb9d84
Fetch:   bash scripts/with-env.sh python3 -I art/lib/blender/acquire.py fetch \
             sketchfab:5d282484e7df4894958e4dfbaccb9d84 /tmp/benchmark/tree/oakfree
         (198,792 tris: a 190,788-tri photoscan-style trunk and branches with one 8192 px base map,
         plus 4,002 alpha-cut leaf cards in two 1k/512 px red-oak leaf photo atlases.)

Decision (decide.py): download. Other candidates were rendered and rejected, see report.json.

Pipeline (Blender 5.3, Z up, origin at the trunk base, front -Y):
  stage trunk     import, normalize to 10 m, split trunk (opaque) from cards (alpha-cut), bake the trunk
                  to ~3.5k tris with optimize_model.optimize_to_budget (keep_work), save work.blend.
  stage assemble  per leaf variant (summer, turning, autumn): recolor + edge-bleed the leaf atlases,
                  rebuild the card materials (alpha MASK 0.5, double sided), join the cards (2 draw calls),
                  LOD0 = trunk + all cards; LOD1 = decimated trunk + every 10th card grown 2.3x.
                  Writes <out>/oak_<variant>_lod{0,1}.glb (raw, unoptimized) through export_pipeline.
  ship.py         optimize the GLBs, run qa_glb, render, appearance report (separate Blender run).

    nice -n 19 timeout 900 blender --background --factory-startup --python-exit-code 1 \
        --python art/benchmark/tree/build.py -- trunk /tmp/benchmark/tree/oakfree/scene.gltf /tmp/benchmark/tree/work
    nice -n 19 timeout 900 blender --background --factory-startup --python-exit-code 1 \
        --python art/benchmark/tree/build.py -- assemble /tmp/benchmark/tree/work
"""

from __future__ import annotations

import json
import os
import sys
from typing import Any

import bmesh
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "lib", "blender"))

import kitbash  # noqa: E402
import optimize_model  # noqa: E402
from export_pipeline import export_glb  # noqa: E402

TARGET_H = 10.0  # m: a mature oak is 8 to 15 m
TRUNK_TRIS = 6000  # scan reaches 3.4k at IoU 0.80 and 7.3k at 0.855; 6k keeps LOD0 near 14k with the 8k cards
TRUNK_FINAL_TRIS = 6000  # a second collapse pass on the baked low only runs when it is above this (UVs ride along)
LOD1_KEEP = 10  # LOD1 keeps every 10th card
LOD1_GROW = 2.3  # ... and scales it about its own center so the crown still reads full
LOD1_TRUNK_TRIS = 500
LOD1_TRUNK_ZMAX = 4.0  # m: faces above this are dropped from the far trunk
ALPHA_CUT = 0.5
# Leaf color variants built from the one source atlas pair.
VARIANTS = ("summer", "turning", "autumn")
CARD_MATS = ("Material.001", "Material.002")  # the two leaf atlases of the source
TRUNK_MAT = "Material_0"


def _arg(i: int, default: str) -> str:
    """Positional command-line argument after `--`, else default."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    return argv[i] if len(argv) > i else default


# --------------------------------------------------------------------------
# stage 1
# --------------------------------------------------------------------------
def stage_trunk(src: str, out: str) -> None:
    """Import, normalize, split, bake the trunk, save work.blend with the cards beside the low trunk."""
    kitbash.clean_scene()  # the --factory-startup cube would pollute every bbox
    objs = kitbash.import_asset(src)
    for o in objs:  # remember which atlas each card used (normalize keeps distinct materials, this is just the lookup key)
        if o.type == "MESH":
            o["atlas"] = o.material_slots[0].material.name
    issues = kitbash.normalize(objs, target_height_m=TARGET_H)
    print("NORMALIZE", json.dumps(issues, default=str))
    meshes = [o for o in bpy.data.objects if o.type == "MESH" and "atlas" in o]  # (objs is also live-only now)
    trunk = [o for o in meshes if o["atlas"] == TRUNK_MAT]
    cards = [o for o in meshes if o not in trunk]
    print("CARD_MAT_COUNTS", {m: sum(1 for o in cards if o["atlas"] == m) for m in CARD_MATS})
    print("SPLIT trunk objs", len(trunk), "card objs", len(cards))
    method = _arg(3, "auto")  # auto: voxel vs scan by silhouette (scan wins on the scanned trunk)
    res = optimize_model.optimize_to_budget(
        trunk, budget="hero_scan", max_tris=TRUNK_TRIS, out_dir=os.path.join(out, "trunk"), name="oak_trunk",
        method=method, measure=False, keep_work=True,
    )
    print("TRUNK_RESULT", json.dumps({k: res[k] for k in ("method_used", "fallback_reason", "pass", "after", "bake_seconds")}, default=str))
    low = bpy.data.objects["oak_trunk_low"]
    low_tris = sum(len(p.vertices) - 2 for p in low.data.polygons)
    if low_tris > TRUNK_FINAL_TRIS:
        mod = low.modifiers.new("d", "DECIMATE")
        mod.ratio = TRUNK_FINAL_TRIS / low_tris
        with bpy.context.temp_override(object=low, active_object=low):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    odd = [o.name for o in cards if o["atlas"] not in CARD_MATS]
    print("ODD_CARD_OBJECTS", odd)
    for o in list(bpy.data.objects):  # keep only the low trunk and the cards; drop the 190k source and temp work
        if o is not low and o not in cards:
            bpy.data.objects.remove(o, do_unlink=True)
    for im in bpy.data.images:
        if not im.packed_file and im.source == "FILE":
            im.pack()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, "work.blend"), compress=True)


# --------------------------------------------------------------------------
# stage 2
# --------------------------------------------------------------------------
def _bleed(rgb: np.ndarray, alpha: np.ndarray, iters: int = 24) -> np.ndarray:
    """Dilate opaque colors into the transparent texels so mipmaps and filtering do not pull in black."""
    out = rgb.copy()
    known = alpha > 0.5
    for _ in range(iters):
        if known.all():
            break
        acc = np.zeros_like(out)
        cnt = np.zeros(known.shape, dtype=np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            k = np.roll(known, (dy, dx), (0, 1))
            acc += np.roll(out, (dy, dx), (0, 1)) * k[..., None]
            cnt += k
        grow = (~known) & (cnt > 0)
        out[grow] = acc[grow] / cnt[grow, None]
        known = known | grow
    return out


def _variant_pixels(px: np.ndarray, variant: str) -> np.ndarray:
    """Recolor a leaf atlas (sRGB values, RGBA float). autumn = source, summer = reds and oranges to greens."""
    rgb, a = px[..., :3].copy(), px[..., 3]
    if variant != "autumn":
        hsv = kitbash._rgb_to_hsv(rgb)
        leaf = (hsv[..., 1] > 0.45) & (hsv[..., 2] > 0.45) & (hsv[..., 0] < 0.2)  # red/orange/yellow leaf, not the brown twig
        h2, s2, v2 = hsv[..., 0].copy(), hsv[..., 1].copy(), hsv[..., 2].copy()
        h2[leaf] = 0.20 + hsv[..., 0][leaf] * 0.55
        s2[leaf] = np.clip(hsv[..., 1][leaf] * 0.85, 0, 1)
        v2[leaf] = hsv[..., 2][leaf] * 0.82
        green = (hsv[..., 0] >= 0.2) & (hsv[..., 0] < 0.45)  # existing greens deepen a little too
        v2[green] = hsv[..., 2][green] * 0.85
        summer = kitbash._hsv_to_rgb(np.stack([h2, s2, v2], axis=-1))
        rgb = summer if variant == "summer" else 0.5 * summer + 0.5 * rgb
    rgb = _bleed(rgb, a)
    return np.concatenate([rgb, a[..., None]], axis=-1)


def _leaf_image(src: Any, variant: str, out: str) -> Any:
    """A recolored, edge-bled copy of the source atlas, saved as PNG and loaded as sRGB."""
    w, h = src.size
    src.colorspace_settings.name = "Non-Color"  # raw sRGB numbers in, raw out: no transfer function round trip
    px = np.empty(w * h * 4, dtype=np.float32)
    src.pixels.foreach_get(px)
    px = _variant_pixels(px.reshape(h, w, 4), variant)
    img = bpy.data.images.new(f"leaf_{variant}_{w}x{h}", w, h, alpha=True)
    img.colorspace_settings.name = "Non-Color"
    img.alpha_mode = "STRAIGHT"
    img.pixels.foreach_set(px.astype(np.float32).ravel())
    path = os.path.join(out, f"{img.name}.png")
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)
    loaded = bpy.data.images.load(path)
    loaded.colorspace_settings.name = "sRGB"
    loaded.alpha_mode = "STRAIGHT"
    loaded.pack()
    return loaded


def _card_material(name: str, image: Any) -> Any:
    """Principled leaf material: alpha MASK (GREATER_THAN node, the exporter emits alphaMode MASK), double sided."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.interpolation = "Linear"
    gt = nt.nodes.new("ShaderNodeMath")
    gt.operation = "GREATER_THAN"
    gt.inputs[1].default_value = ALPHA_CUT
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], gt.inputs[0])
    nt.links.new(gt.outputs["Value"], bsdf.inputs["Alpha"])
    bsdf.inputs["Roughness"].default_value = 0.8
    bsdf.inputs["Specular IOR Level"].default_value = 0.1
    m.use_backface_culling = False  # glTF doubleSided
    return m


def _sources(mat_name: str) -> Any:
    """Base color image of a source card material."""
    return bpy.data.images[f"{mat_name}_baseColor.png"]


def _cards_by_mat() -> dict[str, list[Any]]:
    """Leaf-card objects grouped by atlas material name, sorted for repeatable output."""
    out: dict[str, list[Any]] = {m: [] for m in CARD_MATS}
    for o in bpy.data.objects:
        if o.type == "MESH" and o.name != "oak_trunk_low" and "atlas" in o:
            out[o["atlas"]].append(o)
    return {k: sorted(v, key=lambda o: o.name) for k, v in out.items()}


def _join_cards(name: str, groups: list[tuple[Any, list[Any]]], keep: int, grow: float) -> Any:
    """New object from copies of the cards: keep every `keep`th, scaled by `grow` about its own center."""
    bm = bmesh.new()
    mats: list[Any] = []
    for mat, objs in groups:
        mats.append(mat)
        uv_src = None
        for i, o in enumerate(objs):
            if i % keep:
                continue
            me = o.data
            uv_src = me.uv_layers.active
            ctr = np.mean([v.co[:] for v in me.vertices], axis=0)
            vmap = {}
            uvl = bm.loops.layers.uv.verify()
            for v in me.vertices:
                p = ctr + (np.array(v.co[:]) - ctr) * grow
                vmap[v.index] = bm.verts.new(p.tolist())
            for poly in me.polygons:
                f = bm.faces.new([vmap[i2] for i2 in poly.vertices])
                f.material_index = len(mats) - 1
                for loop_i, bl in zip(poly.loop_indices, f.loops, strict=True):
                    bl[uvl].uv = uv_src.data[loop_i].uv
    me2 = bpy.data.meshes.new(name)
    bm.to_mesh(me2)
    bm.free()
    for m in mats:
        me2.materials.append(m)
    ob = bpy.data.objects.new(name, me2)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _lod1_trunk(low: Any) -> Any:
    """Far trunk: only the lower faces (the crown cards hide the twigs), then collapse-decimated; same material and UVs.

    A plain collapse stalls at ~1.4k tris on the baked trunk (many disconnected shells), so the upper
    shells are dropped first.
    """
    dup = low.copy()
    dup.data = low.data.copy()
    dup.name = "oak_trunk_lod1"
    bpy.context.scene.collection.objects.link(dup)
    bm = bmesh.new()
    bm.from_mesh(dup.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z > LOD1_TRUNK_ZMAX], context="FACES")
    bm.to_mesh(dup.data)
    bm.free()
    tris = sum(len(p.vertices) - 2 for p in dup.data.polygons)
    mod = dup.modifiers.new("d", "DECIMATE")
    mod.ratio = min(1.0, LOD1_TRUNK_TRIS / tris)
    with bpy.context.temp_override(object=dup, active_object=dup):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    print("LOD1_TRUNK_TRIS", sum(len(p.vertices) - 2 for p in dup.data.polygons))
    return dup


def stage_assemble(out: str) -> None:
    """For each leaf variant build and export LOD0 and LOD1 (raw GLBs; ship.py optimizes and checks)."""
    bpy.ops.wm.open_mainfile(filepath=os.path.join(out, "work.blend"))
    low = bpy.data.objects["oak_trunk_low"]
    cards = _cards_by_mat()
    srcs = {m: _sources(m) for m in CARD_MATS}
    lod1_trunk = _lod1_trunk(low)
    stats: dict[str, Any] = {}
    for v in VARIANTS:
        mats = [_card_material(f"leaf_{v}_{i}", _leaf_image(srcs[m], v, out)) for i, m in enumerate(CARD_MATS)]
        pairs = list(zip(mats, [cards[m] for m in CARD_MATS], strict=True))
        lod0 = _join_cards(f"oak_{v}_cards", pairs, 1, 1.0)
        lod1 = _join_cards(f"oak_{v}_cards_lod1", pairs, LOD1_KEEP, LOD1_GROW)
        for tag, parts in (("lod0", [low, lod0]), ("lod1", [lod1_trunk, lod1])):
            info = export_glb(parts, os.path.join(out, f"oak_{v}_{tag}.glb"), optimize=False)
            stats[f"{v}_{tag}"] = {"tris": sum(len(p.vertices) - 2 for o in parts for p in o.data.polygons), "raw_kb": round(info["raw_kb"])}
        for o in (lod0, lod1):
            bpy.data.objects.remove(o, do_unlink=True)
    print("ASSEMBLE", json.dumps(stats))


if __name__ == "__main__":
    stage = _arg(0, "")
    if stage == "trunk":
        stage_trunk(_arg(1, ""), _arg(2, "/tmp/benchmark/tree/work"))
    elif stage == "assemble":
        stage_assemble(_arg(1, "/tmp/benchmark/tree/work"))
    else:
        raise SystemExit("usage: build.py -- trunk <scene.gltf> <outdir> [method] | assemble <outdir>")
