---
name: blender-optimize
description: One-call optimizer that turns any downloaded or built 3D model into a budget-compliant GLB (decimate, merge materials, re-bake base/normal/ORM from the original, export, QA). Use when a model fails qa_glb.mjs for triangles, materials or texture size.
---

# blender-optimize

`art/lib/blender/optimize_model.py` does the whole job in one call.

Workflow: download (blender-acquire) -> `kitbash.normalize` -> `optimize_to_budget` -> QA -> ledger row
(`docs/assets.md` and `src/game/credits.ts`). Never commit downloads or generated GLBs.

```bash
nice -n 19 timeout 900 blender --background --factory-startup --python-exit-code 1 \
  --python art/lib/blender/optimize_model.py -- --in /tmp/acquire/x/scene.gltf \
  --budget hero --out /tmp/optimize/x [--name x] [--method voxel|scan|auto|quadriflow|twopass|collapse] \
  [--max-tris N] [--atlas 1024] [--height 0.3 | --length 4.2 --long-axis Y] [--clearcoat 1.0 0.05] [--max-input-tris 2000000]
```

Exit code 2 when QA fails (the `OPTIMIZE_RESULT` JSON line is still printed); scan-like models: use `--budget hero_scan`.

In Python: `optimize_to_budget(objs, budget="hero"|"hero_scan"|"large"|"small", out_dir=..., name=..., max_tris=None, atlas=None, keep_uv=True, method="voxel", max_input_tris=2_000_000, measure=True, keep_work=False, clearcoat=None)`.
`name` must match `[A-Za-z0-9_.-]+`. Modifiers and shape keys are baked in; temporary datablocks are removed afterwards (`keep_work=True` keeps them); sources are untouched. The result has `method_used`, `fallback_reason` and `uv_kept`.
Methods (`method=` / `--method`): `voxel` (default: voxel remesh, relax, collapse decimate, snap to original, bake), `quadriflow` (voxel remesh + Quadriflow quads; cancels on many scans, then falls back to `voxel` and reports `fallback_reason`), `twopass`, `collapse`, `scan` (detailed scanned organic parts: fine voxel close, drop floating shells, plain collapse, no relax or snap, then re-bake base/normal/ORM from the original), `auto` (tries `voxel` and `scan` on copies, keeps the better silhouette IoU unless voxel is within 0.01; scores in `auto_scores`; a candidate that stalls is skipped). Smooth products (shoe, car body) stay `voxel`; a scanned trunk goes `scan`. Optimize one part per call (trunk and shoe need different methods); the optimizer reduces only the opaque group, so there is no per-class method map.
`clearcoat=(weight, roughness)` puts a clear coat on the baked material (the bake cannot carry one; exported as KHR_materials_clearcoat).
Foliage cards: alpha-cut materials whose triangles are small (many, median area under 0.3% of the bbox diagonal squared) are kept whole, never decimated, atlas capped, edge bleed on the leaf color (no dark fringes); `result["cards"]` counts them. `foliage_cards.py`: `bleed_edges`, `recolor_cards` (hue/sat/value variants, alpha and MASK untouched, `keep_below_sat` keeps twig brown), `make_far_lod(cards, max_tris=1500, trunk=obj)` (every Nth card grown by sqrt(N), plus a collapsed trunk). Cards count toward the triangle budget; cards over 80% of it raise a ValueError before any bake (use `make_far_lod`, a larger budget, or fewer cards). The optimizer's QA passes `--long-axis any`, so it never warns about a car being long on Z.
Budgets: hero_scan 15k tris / 4 mats / 1k maps (scanned organic models), hero 8k tris / 4 mats / 1k maps, large 20k / 4 / 1k maps, small 2k / 2 / 512. Maps are 1k x3: three 2k maps are 67 MB, over every VRAM cap, so a 2k atlas is refused with a clear error. More glass/alpha-cut materials than the budget allows is refused too.
It returns before/after tris, materials, textures, VRAM, KB, bake seconds, `silhouette_iou`,
`appearance_delta`, the `qa` report (`pass`) and `<out>/<name>_{before,after,compare}.png`.

Rules learned:
- LOOK at `_compare.png`. QA passing does not mean it looks right. Plain collapse
  decimation of scans (UV-split shells, 25k+ tris) crumples at 8k (sneaker IoU 0.96); the
  remesh methods keep it clean. If 8k still looks rough, use `--budget hero_scan` (15k)
  and say so in the ledger row.
- Glass/transmission and alpha-cut cards are kept as their own materials (not baked).
- Skinned meshes are refused; optimize the static mesh, then rig.
- Sneaker (29k scan) at 8k, silhouette IoU: collapse 0.964, twopass 0.978, voxel 0.980 (CLI drill: 7,635 tris, QA pass, looks near identical, ~9/10). Quadriflow was cancelled at every voxel size on this mesh, so it is not the default.
- qa_glb counts triangles that collapse under meshopt's 14-bit position quantization as degenerate. The remesh path welds at diag/8192 and removes needle faces (`_clean`), so the 8k sneaker passes QA; regression test in test_optimize_model.py.
- Scanned bark (oak trunk, 190k tris, 181 loose shells, 43% boundary edges): `voxel` gave IoU 0.586 at 4.9k tris, facets, spiky roots, black patch, and stalled below ~7k tris; `scan` gave 0.855 at 7.3k and 0.803 at 3.4k with continuous roots and readable bark. A UV-split triangle soup cannot keep its UVs through collapse (no shared edges), so the normal-map re-bake carries the detail. LOOK at `_compare.png`.
- Vertex-group boundary protection made collapse worse on scans; it is deliberately not used.
- Bake time is ~1 min for 30k high tris at 1024.
- Quadriflow cancels on some voxel meshes (not manifold enough); the tool retries other voxel sizes, then falls back to `voxel` and reports `fallback_reason`. Never trust a method name without reading `method_used`.
- Self-test (Blender self-tests, CI does not run them; about 15 min): `nice -n 19 timeout 1700 blender --background --factory-startup --python-exit-code 1 --python art/lib/blender/test_optimize_model.py -- /tmp/optimize/selftest`.
