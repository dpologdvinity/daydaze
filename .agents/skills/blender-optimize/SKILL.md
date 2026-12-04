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
  --budget hero --out /tmp/optimize/x [--max-tris 15000] [--atlas 1024]
```

In Python: `optimize_to_budget(objs, budget="hero"|"large"|"small", out_dir=..., name=..., max_tris=None, atlas=1024, keep_uv=True)`.
Methods (`method=` / `--method`): `quadriflow` (default: voxel remesh, Quadriflow, snap to original, bake; falls back to `twopass`), `twopass`, `voxel`, `collapse`.
Budgets: hero_scan 15k tris / 4 mats / 1k maps (scanned organic models), hero 8k tris / 4 mats / 1k maps, large 20k / 4 / 2k cap, small 2k / 2 / 512.
It returns before/after tris, materials, textures, VRAM, KB, bake seconds, `silhouette_iou`,
`appearance_delta`, the `qa` report (`pass`) and `<out>/<name>_{before,after,compare}.png`.

Rules learned:
- LOOK at `_compare.png`. QA passing does not mean it looks right. Scanned models
  (UV-split shells, 25k+ tris) crumple at 8k: the Sketchfab sneaker (29k) was ragged at 8k
  (IoU 0.96) and near-identical at 15k (IoU 0.99). Use `--budget large --max-tris 15000`
  for hero-quality scans and say so in the ledger row.
- Glass/transmission and alpha-cut cards are kept as their own materials (not baked).
- Skinned meshes are refused; optimize the static mesh, then rig.
- Sneaker (29k scan) at 8k, silhouette IoU: collapse 0.964, twopass 0.978, voxel 0.980, quadriflow 0.987 (looks near identical); at 15k quadriflow 0.995.
- qa_glb counts triangles that collapse under meshopt's 14-bit position quantization as degenerate. The remesh path welds at diag/8192 and removes needle faces (`_clean`), so the 8k sneaker passes QA; regression test in test_optimize_model.py.
- Vertex-group boundary protection made collapse worse on scans; it is deliberately not used.
- Bake time is ~1 min for 30k high tris at 1024.
- Self-test: `art/lib/blender/test_optimize_model.py` (about 5 min).
