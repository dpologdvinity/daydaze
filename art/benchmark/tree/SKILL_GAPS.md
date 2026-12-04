# Oak tree benchmark: skill and toolkit gaps

Result: CC-BY "Oak tree 3d model free" (iGauravRajput), LOD0 11,275 tris, LOD1 1,302 tris, 3 materials,
3 draws, both pass `qa_glb.mjs`. Score 5.5 of 10 (canopy 8, trunk 3). Details in `report.json`.
The game already owns stylized tree packs (Textured Stylized Trees, Ultimate Stylized Nature);
this adds a photo-leaf realistic oak, a different look, not a replacement.

## 1. `optimize_to_budget` destroys foliage-heavy models and bark
- Input here: 190k-tri trunk plus 4,002 separate leaf quads. The kept-card path runs `_decimate` on the card
  group (25% of the budget), which would collapse independent quads; I bypassed it by optimizing only the trunk
  and handling cards myself.
- Trunk: `RuntimeError: decimation stuck at 7166 tris (target 3500)` (voxel result is many disconnected shells).
  The same bake later reached 3,442 tris with target 7,500, so the stall depends on the target.
  Plain collapse on the baked trunk also stalls (`ratio 0.05` still gives 1,388 tris).
- The voxel remesh + re-bake turns a scanned trunk into facets and spikes (see `trunk_closeup`). Roots become
  flat shards, bark shows baked blur, dark patches. A scanned tree needs a different path: keep the source
  UVs and collapse with seam protection, or build the trunk from a tube skeleton and project the scan bark texture.
- Proposed fix: add `optimize_to_budget(..., foliage="cards")` that leaves cut cards untouched (no decimate),
  only shrinks their atlases, and reports card count; add a "drop shells above z" (far LOD) helper.

## 2. `kitbash.normalize` merges different materials
`merge_duplicate_materials` strips the `.001` suffix, so `Material.001` and `Material.002` (two different leaf
atlases) and the trunk's `Material_0.001` all collapsed into one `Material` (report said `materials_merged: 4002`),
losing which card used which atlas. Also `objs` returned by `import_asset` holds freed empties after `normalize`
(`ReferenceError: StructRNA of type Object has been removed`), so callers must re-query `bpy.data.objects`.
`--factory-startup` leaves the default `Cube` in the scene, and my first split put it in the "cards" list.
Fix: merge only when the node trees and images match; return the surviving mesh objects from `normalize`;
`import_asset` docs should tell scripts to delete the Cube.

## 3. No alpha-card / foliage tooling
`organic_natural` says "no trees" and "no alpha-textured card variant". Written by hand in `build.py`:
leaf material with alpha through a `GREATER_THAN` node (exports as `alphaMode MASK`, `doubleSided`),
edge bleed (dilate color under alpha 0 so mipmaps do not darken the fringe), atlas recolor to make
variants (hue remap by saturation/value mask keeps the twig brown), far LOD from every Nth card grown about
its own center. Proposed `foliage.py`: `make_leaf_material(image, cutoff)`, `bleed_edges(image)`,
`recolor_atlas(image, variant)`, `far_lod_cards(objs, keep, grow)`.
Three.js gotchas not testable headless here: back faces of a double-sided card flip the normal (cards shade dark
from behind unless normals are sphere-projected or the leaves are lit unlit-ish); MASK needs `alphaTest` and
`transparent=false`; shadows need `customDepthMaterial` with alphaTest for cut-out leaves (not checked, no browser run).

## 4. LOD helpers
`make_lod_and_instances` is decimate-ratio only; it cannot make a far tree LOD (cards cannot be decimated, shells
stall). Proposed `make_card_lod` plus billboard/impostor baking from the bake pipeline (a canopy blob with
baked color was not attempted).

## 5. Acquire
- `fetch polyhaven:jacaranda_tree ... 1k gltf --max-tris 320000` fails with
  `ValueError: file too large: 157286401 bytes > 157286400`: the 150 MB cap is hit by one byte on a legitimate
  real-leaf-card tree. Proposed: a `--max-file-mb` flag, or fetch the glb variant.
- Sketchfab search puts furniture in "oak" results ("Minimalist Bench"); read names. Quercus scans from
  ffish.asia (CC0) are 358k to 4M tris, over the cap, and were not tried.
- Glb import of this model takes ~80 s (8192 px JPEG plus 4,005 nodes); stage 1 of `build.py` takes ~6 min,
  so it saves `work.blend` for stage 2.

## 6. appearance.report on foliage vs photo
Needs a foliage mask; the photo has blue backlit shadows and neighbor trees, so hue notes read "orange vs blue".
The score here is by eye next to the photo, the report is recorded but marked not valid in `report.json`.

## Ledger text (not added to `docs/assets.md` or `credits.ts`: nothing ships)
| Oak tree 3d model free | iGauravRajput (Sketchfab) | CC-BY 4.0 | https://sketchfab.com/3d-models/5d282484e7df4894958e4dfbaccb9d84 | Street and park tree: oak, three leaf-color variants (benchmark only, not shipped) |

## Update (blender-gaps-4): the trunk gap is fixed in the toolkit and the benchmark was re-run end to end

- Why the first assembled tree still looked old: `build.py assemble` and `ship.py` read `work/work.blend`, written by
  `build.py trunk` with the old voxel trunk, and nobody re-ran the trunk stage. A rebuild into a new work dir fixed it.
- `build.py trunk` now defaults to `method=auto` (scan wins, voxel stalls), trunk target 6000 tris, no second decimation.
  LOD0 is 13,824 tris (trunk 5,820 + 8,004 card tris), so `ship.py` QA uses `--max-tris 15000` for LOD0. LOD1 stays 1,303.
  All six variant GLBs pass qa_glb.
- Budget honesty: scan gives silhouette IoU 0.80 at 3.4k and 0.84 to 0.86 at 6k to 7.3k tris. A 3.4k trunk is not enough for
  roots plus bark; about 6k (the `hero_scan` class for the trunk alone) is justified, which makes the whole tree a 15k-class asset.
- Remaining: base close-up is faceted with blurry bark (re-bake is 1k for a 190k-tri scan); overall score 6.5 by eye.
