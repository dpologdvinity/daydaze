---
name: blender-optimize
description: One-call optimizer that turns any downloaded or built 3D model into a budget-compliant GLB (decimate, merge materials, re-bake base/normal/ORM from the original, export, QA). Use when a model fails qa_glb.mjs for triangles, materials or texture size.
---

# blender-optimize

`art/lib/blender/optimize_model.py` does the whole job in one call.

Workflow: download (blender-acquire) -> `kitbash.normalize` -> `optimize_to_budget` -> QA -> ledger row
(`docs/assets.md` and `src/game/core/credits.ts`). Never commit downloads or generated GLBs.

```bash
nice -n 19 timeout 900 blender --background --factory-startup --python-exit-code 1 \
  --python art/lib/blender/optimize_model.py -- --in /tmp/acquire/x/scene.gltf \
  --budget hero --out /tmp/optimize/x [--name x] [--method voxel|scan|auto|quadriflow|twopass|collapse] \
  [--max-tris N] [--atlas 1024] [--height 0.3 | --length 4.2 --long-axis X|Y|Z|any] [--rotate-z 90] [--clearcoat 1.0 0.05] [--max-input-tris 2000000] \
  [--planar 6] [--time-budget 300] [--no-weld] [--max-materials N] [--max-bones N] [--plan auto|bake|repack] [--hard-timeout 1500]
```

Exit code 2 when QA fails (the `OPTIMIZE_RESULT` JSON line is still printed); scan-like models: use `--budget hero_scan`.

In Python: `optimize_to_budget(objs, budget="hero"|"hero_scan"|"large"|"small", out_dir=..., name=..., max_tris=None, atlas=None, keep_uv=True, method="voxel", max_input_tris=2_000_000, measure=True, keep_work=False, clearcoat=None, weld=True, planar_deg=None, time_budget_s=None, skinned=None, max_bones=None, max_materials=None, plan="auto", edit_maps=None, keep_parts=False)`.
`name` must match `[A-Za-z0-9_.-]+`. Modifiers and shape keys are baked in; temporary datablocks are removed afterwards (`keep_work=True` keeps them); sources are untouched. The result has `method_used`, `fallback_reason` and `uv_kept`.
Methods (`method=` / `--method`): `voxel` (default: voxel remesh, relax, collapse decimate, snap to original, bake), `quadriflow` (voxel remesh + Quadriflow quads; cancels on many scans, then falls back to `voxel` and reports `fallback_reason`), `twopass`, `collapse`, `scan` (detailed scanned organic parts: fine voxel close, drop floating shells, plain collapse, no relax or snap, then re-bake base/normal/ORM from the original), `auto` (tries `voxel` and `scan` on copies, keeps the better silhouette IoU unless voxel is within 0.01; scores in `auto_scores`; a candidate that stalls is skipped). Smooth products (shoe, car body) stay `voxel`; a scanned trunk goes `scan`. Optimize one part per call (trunk and shoe need different methods); the optimizer reduces only the opaque group, so there is no per-class method map.
`clearcoat=(weight, roughness)` puts a clear coat on the baked material (the bake cannot carry one; exported as KHR_materials_clearcoat).
Foliage cards: alpha-cut materials whose triangles are small (many, median area under 0.3% of the bbox diagonal squared) are kept whole, never decimated, atlas capped, edge bleed on the leaf color (no dark fringes); `result["cards"]` counts them. `foliage_cards.py`: `bleed_edges`, `recolor_cards` (hue/sat/value variants, alpha and MASK untouched, `keep_below_sat` keeps twig brown), `make_far_lod(cards, max_tris=1500, trunk=obj, on_trunk_stall="warn"|"raise")` (every Nth CARD, a card being a connected polygon group, so curved multi-triangle leaves stay whole; grown by sqrt(N); plus a welded, collapsed trunk, whose achieved count is `far_lod_trunk_tris` and which warns loudly when over `trunk_tris`). Cards count toward the triangle budget; cards over 80% of it raise a ValueError before any bake (use `make_far_lod`, a larger budget, or fewer cards). The optimizer's QA passes `--long-axis any`, so it never warns about a car being long on Z.
Budgets: hero_scan 15k tris / 4 mats / 1k maps (scanned organic models), hero 8k tris / 4 mats / 1k maps, large 20k / 4 / 1k maps, small 2k / 2 / 512. Maps are 1k x3: three 2k maps are 67 MB, over every VRAM cap, so a 2k atlas is refused with a clear error. More glass/alpha-cut materials than the budget allows is refused too.
It returns before/after tris, materials, textures, VRAM, KB, bake seconds, `silhouette_iou`,
`appearance_delta`, the `qa` report (`pass`) and `<out>/<name>_{before,after,compare}.png`.

New options (all tested in `test_optimize_model.py`):
- `weld=True` (default): merge seam-split vertices by distance (`kitbash.weld_by_distance`) on the copy being reduced, before any collapse/scan/voxel. The glTF importer splits every UV seam, and Decimate tears split shells into shards while IoU and QA stay green; the weld removes them. The source and the bake's high mesh are not welded. Double-sided twin faces (leaves, fences) are protected from the weld; a merged pair keeps one vertex's weights.
- `planar_deg=6` (architecture): dissolve near-coplanar faces first (UV and material borders delimit), so walls and roof planes stay flat; best with `method="collapse"` (a noisy 2.7k-tri house reduced to 24 tris with 97% of the area on the 7 ideal normals, versus 37% without).
- `time_budget_s` / auto guards: `method="auto"` skips the second candidate when the first scores `AUTO_GOOD_IOU` (0.985), when the mesh has over `AUTO_SLOW_TRIS` (50k) triangles, or when `time_budget_s` is spent; the skip is in `auto_scores`. A candidate that FAILED never counts as the first. A stuck voxel decimation (`decimation stuck at N tris`) falls back to `scan` (explicit `voxel` too) and says so in `fallback_reason`.
- Rigged meshes (`skinned=None` auto-detects, `True` demands, `False` refuses): pass the meshes AND the armature. Per material group: welded copy, collapse with the Armature modifier and vertex groups kept (weights interpolate, limited to 4 joints, renormalized), fresh atlas, bake from the ORIGINAL at REST pose, `export_glb([armature, *meshes])` with every action (`use_fake_user` set while running, restored after). The result has `skinned` (`bones`, `groups`, `actions`, `pose_iou`: original vs reduced silhouette IoU at rest and at mid-frame of up to 3 actions); `silhouette_iou` is the minimum. Refusals: shape keys on a skinned mesh, more than one armature, `max_input_tris` exceeded, passing `method`/`keep_uv`/`planar_deg`/`clearcoat`/`time_budget_s` for a rig (they would be ignored), no armature or no bones, no vertex groups, groups matching no bone, a static + skinned mix, more material groups than the budget. `max_bones=N` fails QA above N joints. Glass/alpha-cut groups of a rig keep their material (no bake). LOOK at a close-up too: IoU cannot see surface shards.
- Atlas per group is `atlas` scaled by sqrt of the group's triangle share (min 128): body 1024, small parts smaller.

Newer options (tested in `test_optimize_gaps.py`, run command in its header):
- `plan="auto"` (default) takes the REPACK fast path when the model is already inside the budget (tris, used materials, texture VRAM at `atlas` px): no decimation, no re-bake, UVs byte-identical (`result["uv_digest"]` equals the source's digest), maps only resized to power-of-two <= `atlas`, unused maps dropped, separate roughness/metallic/AO packed into one ORM; a 3,720-tri burger takes 3 s instead of 3 min and keeps its hand-editable UVs. `plan="repack"` demands it (ValueError otherwise), `plan="bake"` always bakes. `result["plan"]` says which ran. `edit_maps` forces the bake.
- `edit_maps=fn(maps)` (also on `bake_high_to_low`): called once with the baked maps as float RGBA numpy arrays (`base`, `normal`, `orm`, `emit`; row 0 is the bottom) before the PNGs are written; edit in place or return replacements. Use it to set roughness by color class (classify `base` by hue, write `orm[..., 1]`).
- Emission: an emissive material keeps an emissive map; its strength rides on the material, so a strength above 1 exports `KHR_materials_emissive_strength` instead of being clipped into an 8-bit map or baked into the base color (`bake_stats["emit_strength"]`).
- Watchdog: every stage prints `[optimize] <method> | <stage> (+Ns)`; each reduction candidate has a hard deadline (`CANDIDATE_S`, 240 s) checked between stages and loop passes, raising `StageTimeout` that names the stage; `method="auto"` catches it per candidate and falls back to collapse (reason in `fallback_reason`). The coffee-table hang was Blender's planar dissolve on a 370k-tri voxel mesh with a huge flat top: the cheap planar pass now skips above `PLANAR_MAX_TRIS` (100k) and the voxel size coarsens when the estimate passes `MAX_VOXEL_FACES` (1.5M). The CLI aborts with exit 124 and a message naming the stuck stage after `--hard-timeout` seconds (a Blender operator cannot be interrupted from Python); library callers keep their process.
- Articulated props: `optimize_to_budget(objs, keep_parts=True, ...)` or `optimize_parts({"node name": mesh_obj}, budget=..., out_dir=..., name=..., targets=None)` reduces every part on its own copy and keeps names, parents, empties, origins and local transforms (set each origin at its joint and parent the chain with identity parent inverse first). Thin bars (<= 300 tris, or at least 6x longer than wide up to 1,000 tris) are never decimated; the rest share the triangle budget. Each part keeps its own material (no atlas bake). The export runs gltf-transform without quantization (`export_glb(keep_nodes=True)`), because quantization rewrites leaf-node transforms; `qa_glb.mjs --expect-nodes arm:shoulder,head:arm` (and `--expect-tree file.json`) fail when a part or parent is lost. `result["nodes"]` is the node tree read back from the file.

Rules learned:
- LOOK at `_compare.png`. QA passing does not mean it looks right. Plain collapse
  decimation of scans (UV-split shells, 25k+ tris) crumples at 8k (sneaker IoU 0.96); the
  remesh methods keep it clean. If 8k still looks rough, use `--budget hero_scan` (15k)
  and say so in the ledger row.
- Glass/transmission and alpha-cut cards are kept as their own materials (not baked).
- Skinned meshes are supported (see above); no armature/weights means a clear refusal.
- Sneaker (29k scan) at 8k, silhouette IoU: collapse 0.964, twopass 0.978, voxel 0.980 (CLI drill: 7,635 tris, QA pass, looks near identical, ~9/10). Quadriflow was cancelled at every voxel size on this mesh, so it is not the default.
- qa_glb counts triangles that collapse under meshopt's 14-bit position quantization as degenerate. The remesh path welds at diag/8192 and removes needle faces (`_clean`), so the 8k sneaker passes QA; regression test in test_optimize_model.py.
- Scanned bark (oak trunk, 190k tris, 181 loose shells, 43% boundary edges): `voxel` gave IoU 0.586 at 4.9k tris, facets, spiky roots, black patch, and stalled below ~7k tris; `scan` gave 0.855 at 7.3k and 0.803 at 3.4k with continuous roots and readable bark. A UV-split triangle soup cannot keep its UVs through collapse (no shared edges), so the normal-map re-bake carries the detail. LOOK at `_compare.png`.
- Vertex-group boundary protection made collapse worse on scans; it is deliberately not used.
- Bake time is ~1 min for 30k high tris at 1024.
- Quadriflow cancels on some voxel meshes (not manifold enough); the tool retries other voxel sizes, then falls back to `voxel` and reports `fallback_reason`. Never trust a method name without reading `method_used`.
- Self-test (Blender self-tests, CI does not run them; about 15 min): `nice -n 19 timeout 1700 blender --background --factory-startup --python-exit-code 1 --python art/lib/blender/test_optimize_model.py -- /tmp/optimize/selftest`.
