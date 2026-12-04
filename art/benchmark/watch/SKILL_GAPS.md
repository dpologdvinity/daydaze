# Skill gaps found while building the wristwatch (benchmark task 9)

Format: obstacle, what I tried, what the skill/tool said or lacked, proposed fix.

## 1. No way to get a clean orthographic reference (biggest gap)

- Tried: `blender-reference-matching` says "Prefer straight-on orthographic-ish shots on a plain backdrop"
  from Wikimedia Commons. Commons searches for "wristwatch", "dial", "isolated white background" returned
  lifestyle shots (watch on a wrist, in a gift box, on a dark table, 3/4 angle). No clean front or side
  silhouette photo of a plain watch turned up in ~10 queries. None of the three photos I kept (Seiko 5 SSK003 in a
  box, Binkada on a dark table, a wrist shot) can be thresholded into a silhouette.
- Missing: the skill gives no search recipe (category names, `incategory:` filters, product-shot keywords) and
  no fallback when no ortho photo exists. `ref_check.py` / `silhouette_mask` assume a separable backdrop.
- Result: the IoU I report (0.984) is against a SPEC mask (40 mm disc, 47 mm lug-to-lug, 19.6 mm lug gap),
  i.e. it only proves the mesh matches the stated dimensions, not a photo. Side-view IoU not measurable.
- Proposed: add to blender-reference-matching a "no ortho photo" section: (a) search `incategory:"Wristwatches"`
  plus "cutout" / PNG with alpha; (b) build a spec mask (`ref_match.rasterize_outline` of the spec polygon) and say
  so in the report; (c) allow `appearance` against a lifestyle photo with a hand-made ellipse mask (what
  `measure.py` does). Ship a helper `ref_match.spec_mask(shapes)` for discs/rects/ellipses.

## 2. Wikimedia API rate limit and User-Agent policy

- Tried: `curl` to `commons.wikimedia.org/w/api.php` with the default curl UA returned an empty body. With a
  descriptive UA it works, but the shared machine IP hit: "You are making too many requests to the API. Please
  follow the best practices at https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits" after ~4 queries, and
  stayed blocked for about a minute. Putting an email into the UA was blocked by the agent permission classifier.
- Missing: blender-acquire / reference-matching do not mention a UA, that empty output = rate limit, or backoff.
  `acquire.py` has no Commons image search at all (only models/textures/sounds).
- Proposed: add `acquire.commons_images(query, n)` returning (title, url, license, w, h) with UA
  `daydaze-bench/1.0 (https://github.com/dpologdvinity/daydaze)`, 5 s spacing and a printed warning on non-JSON.

## 3. `decide.py` is a keyword lookup that can mislead

- Tried: `decide.py "wristwatch"` -> `build: nothing suitable`. `decide.py "watch"` ->
  `download polyhaven:vintage_pocket_watch (CC0 1.0, 4200 tris, ...)`. Same object class, opposite verdict, and the
  hit is a pocket watch with a chain, not a wristwatch. The tool does not say what the model looks like or whether
  it matches the brief.
- Proposed: print the top 3 hits with titles and previews, and say "verify it matches (shape, scale) before
  downloading"; add a `--require` word list ("wrist", "strap") filter.

## 4. Recipe materials are tuned for ~1 m objects

- `leather.make_leather_material(grain_scale=380)` uses Object coordinates in meters, so on a 20 mm strap the
  grain is sub-pixel at 1k bake resolution. I passed grain_scale=900 and the grain still did not survive the bake
  (the strap looks smooth). `metal.make_metal_material` has the same issue (streak scale in meters), so I used
  plain Principled steel (metallic 1, roughness 0.2) instead.
- Missing: recipes do not state their intended object size or give a "small object" scale rule.
- Proposed: add a `scale_m` parameter (object size in meters) to every recipe that multiplies texture frequencies,
  and note in blender-recipes: "texture frequencies assume ~1 m; for a 0.05 m object pass scale_m=0.05".

## 5. Bake pipeline cost on a shared machine is not budgeted in the skill

- `bake_high_to_low(..., 2048, ao_samples=48)` for a 17-object high-poly took about 16 minutes wall at load 11
  (user nice 19, 2 threads) and the 900 s `timeout` I was told to use would have killed a slower run silently.
  The SKILL says "deterministic and headless" but gives no timing. 1024 px took about 5 minutes.
- Proposed: add a timing table (size x maps x tris) and recommend `maps=("base","normal")` first, ORM last, and
  baking in a separate process from modelling so a timeout does not lose the build.

## 6. qa_glb VRAM default conflicts with the hero-prop table

- First ship at 2048 px (3 textures) gave `QA FAIL: 1 problem(s)` with `VRAM 64.0 MB > 48`. The bake-export
  skill's table says "one 1k-2k atlas set (base, normal, ORM), VRAM <= 48 MB", but 2k x 3 is 64 MB, so "2k" cannot
  pass its own gate. Fixed by baking 1024 (16 MB).
- Proposed: change the table to "1k atlas set (2k only with at most two textures)".

## 7. `bake_high_to_low` joins all materials into one atlas, which kills transmission

- A watch needs glass. Transmission cannot bake, so the crystal had to be excluded from the highs and exported as
  its own object/material after the bake. Nothing in blender-bake-export says how to mix a baked atlas with a
  non-baked glass or emissive part. I found it by trial: exclude from `high_objs`, keep out of the join, export
  both. Proposed: add a 3-line "glass / emissive exceptions" note to the pipeline section.

## 8. Operators in headless: `select_all` poll failure inside `temp_override(object=..)`

- UV unwrap step: wrapping `mode_set(EDIT)` + `bpy.ops.mesh.select_all` in
  `temp_override(active_object=low, object=low, ...)` raised
  `RuntimeError: Operator bpy.ops.mesh.select_all.poll() failed, context is incorrect`.
  Working fix: `select_set` + `view_layer.objects.active = low` then plain `mode_set(mode="EDIT")`, `select_all`,
  `uv.smart_project`. blender-core's "If an operator is unavoidable: use temp_override" is wrong for mode-switching
  operators. Proposed: add "edit-mode operators: set active + selection through view_layer, no temp_override".

## 9. appearance.py needs the object masked; floors silently break it

- `appearance.report` with `film_transparent=True` auto-masks from alpha, but my render has a floor plane, so the
  mask was the whole frame and the verdict said "OVERALL BRIGHT 38 L*" about the floor. The skill mentions alpha
  masks but not that any opaque shadow catcher/floor poisons them. Proposed: tell users to use
  `visible_mask(scene, objs)` (exists) whenever a floor is in frame, and have `report` warn when the mask covers
  more than 80 percent of the frame.

## 10. Smaller notes

- `.agents/skills/blender-core` says run via `run_in_blender.py`; the benchmark brief and bake skill use raw
  `blender --python`. Both work; one canonical form would help.
- Bezel reflections: steel reads as near-white in `lookdev.studio("product")` at ambient 1.0 and the crystal
  gets a milky veil; ambient 0.3 gave usable contrast. The skill's "0.15-0.4 for dark coats" should also say
  "and for polished steel next to a dark dial".
- `qa_glb` warns `bottom of bbox at y=-0.042 (not on the ground)` for a worn-object asset whose origin is the
  case; fine, but a `--no-ground` flag would avoid a permanent warning for non-resting props.
- `ruff format --check art/` would reformat my files; only `ruff check` is the stated gate.
