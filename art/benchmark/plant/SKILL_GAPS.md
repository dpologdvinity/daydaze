# Skill and toolkit gaps found building the potted rubber plant

Task: first test of `foliage_cards.py` on large, individually visible leaves plus a glazed pot.
Each item: what happened, exact text, proposed fix.

1. `bake_pipeline.bake_high_to_low(..., alpha="MASK")` never bakes alpha. The base pass writes
   `px[..., 3] = 1.0`, so MASK builds a material whose alpha is always 1 and nothing is cut out.
   Workaround used here: a second bake of a white-material copy of the high mesh with `margin=0`
   (hit = 1, miss = 0), eroded 2 px, written into the atlas alpha. Fix: add `maps=("alpha",)` or make
   `alpha="MASK"` bake a coverage pass itself and erode it.
2. No tool turns a scanned or heavy leaf mesh into cards. `foliage_cards` only keeps, bleeds, recolors and
   thins cards that already exist. This build needed (all in `build.py`): stem versus leaf classification by
   atlas color, k-means into one cluster per leaf, a PCA-framed curved height-field grid per leaf, UV pack
   without rotation, bake, mask. Fix: add `foliage_cards.cards_from_scan(high, n_cards, grid, atlas)`.
3. `foliage_cards.make_far_lod` treats every polygon as a card (`_card_polys`, stride over polygons). With
   curved multi-triangle cards it keeps every Nth triangle, so each leaf becomes half a leaf with sawtooth
   holes (see `plant_lod0_vs_lod1.png` of the first run). Fix: group polygons into cards (by connected
   component or an object per card) and stride over cards; accept `cards_per_object`.
4. `make_far_lod(trunk=..., trunk_tris=300)` leaves the trunk at 2,643 tris when given a 3,359-tri baked
   mesh (many UV shells): the Decimate collapse stalls silently and the function returns without an error
   or warning. Planar dissolve plus collapse reached ~900, and the result was a crumpled cone, so the final
   build re-runs `optimize_to_budget(budget="small", max_tris=450, atlas=256)` for the far base. Fix: check
   the result and raise or warn when it is over `trunk_tris`, and offer `trunk_method="reoptimize"`.
5. `optimize_to_budget(method="voxel")` on pot + dirt + saucer: `RuntimeError: decimation stuck at 10310
   tris (target 3500)`. `method="scan"` worked. Fix: `auto` should be the default, or voxel should fall back
   to scan on this error instead of raising.
6. Scanned dirt (Poly Haven `potted_plant_04_dirt`) becomes shard-like clutter after the scan reduction.
   Soil is better rebuilt as a lathe disc with a plain dark material. Fix: a `recipes/organic.py` soil recipe
   with a baked bump; skill text should say "do not decimate pebble scans".
7. `kitbash.normalize(objs)` without a target scales by `scene.unit_settings.scale_length`, and after a
   glTF import `Object.dimensions` printed in centimeters (99.1) although the geometry was in meters;
   confusing when checking sizes. Fix: print `report()` bbox in meters after normalize.
8. `commons.py search "<plant words>"` printed nothing for four plant queries and `thumb` refused five files
   ("not found, not the page returned, not an image, or not under an accepted license") without saying which
   test failed (rate limit, SA license or name). No CC photo of a rubber plant could be fetched, so the
   appearance report used the CC-BY Sketchfab preview of the source scan as the reference (a render, not a
   photo). Fix: say the reason (license text found) in the error, and try the `Category:` listing.
9. Exported opaque materials come out `doubleSided: true` (Blender `use_backface_culling` default False),
   which doubles fill cost for the pot. Fix: `export_glb` or `qa_glb` should warn, and the skill should say to
   set `use_backface_culling = True` on opaque materials before export.
10. `lookdev.studio(kind="product")` plus a wall plane behind the camera (azimuth 200 deg) produced a flat
    gray image with no error; check that the camera is inside the room. Fix: a `render_rig` helper for a
    three-quarter turntable that keeps the camera in front of the wall.
11. `qa_glb` warns "bottom of bbox ... (not on the ground)" for LOD1 whenever the far base is decimated;
    harmless once re-baked from the sources, but `make_far_lod` should keep the base z minimum.
12. Slowness: three Cycles bakes plus renders took ~8 min each under a CPU load average of ~20; the skill
    should say to cache the baked atlas while iterating (`reuse` argument in `build.py`), and to delete it
    for the final from-scratch run.
13. Open defects of the shipped build: a brown ring on the pot wall (the soil lathe radius comes from the
    rim lip, wider than the tapered wall at soil height: measure the inner radius at soil height instead),
    a kinked stem root and a stray card shard left of the pot. Score 6 of 10, not 7.
