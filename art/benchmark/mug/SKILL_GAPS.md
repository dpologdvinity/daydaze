# Skill and tool gaps found building the ceramic mug with coffee

Task: benchmark #4, headless Blender 5.3, build from scratch (no mug model exists).
Each entry: what I tried, what the instruction said or lacked, the fix I propose.

## 1. `decide.py` returns plausible-looking but wrong downloads (high)

- Tried: `decide.py "coffee mug"` -> `download polyhaven:coffee_table_round_01 (4044 tris)`;
  `"ceramic mug"` -> `download polyhaven:ceramic_pot`; `"cup"` -> `brass_goblets`.
  `acquire.py search mug` / `teacup` lists only ambientCG surface-imperfection textures or nothing.
- Missing: a relevance check. The search is substring/fuzzy on any token, so "coffee" matches tables,
  and decide.py prints `download` (not `build`) whenever anything hits. An agent that trusts it
  would download a coffee table. The blender-acquire SKILL.md says "Search a second and third
  phrase" but not "read the id; reject a result whose noun differs from the object".
- Fix: in decide.py require the LAST noun of the query (mug, chair, lamp) to appear in the asset
  name or tags, else print `build: nothing suitable (closest: <id>, noun mismatch)`. Add one line to
  SKILL.md: "decide.py matches any word; confirm the noun before downloading."

## 2. ref_match `silhouette_mask` fills holes, so a handle window can never match (high)

- Tried: `ref_check.py` on a mug side view, handle correct. Overlay showed the whole handle window
  orange (reference "present", model "missing"), IoU 0.878 although the handle was right.
- Cause: `silhouette_mask` ends with `fill_holes(_label_largest(m))`; `ref_check.py` runs it even on
  a mask I prepared myself. Mugs, chairs, scissors, any handle or ring cannot be scored.
- Fix: add `fill=True` to `silhouette_mask` and `--no-fill` to ref_check.py (or `--keep-holes
  "x0,y0,x1,y1"` boxes to protect). I worked around it with `art/benchmark/mug/measure.py`, which
  calls `compare_masks` on my own mask (true IoU 0.935 versus the filled 0.878).

## 3. `--keep` / `--erase` run after the largest-blob step (medium)

- Tried: `--keep "60,300,350,545"` to isolate the left mug of a four-mug photo.
- Result: empty mask, then `ValueError: zero-size array to reduction operation minimum which has no
  identity` inside `ref_match._nearest`. The largest blob was the whole backdrop gradient region
  or the mug cluster, and keep removed all of it.
- Fixes: (a) crop BEFORE masking (ref_check `--crop`), (b) `compare_masks` should raise
  `ValueError("reference or model mask is empty")` instead of the numpy error. The skill's
  "Pitfalls" never mention multi-object photos.

## 4. Gradient backdrop: border-median background fails (medium)

- Tried: white glaze on a dark vertical-gradient backdrop. `silhouette_mask` took one border median,
  and half the mug (same gray as the gradient mid-tone) fell out of the mask (a diagonal hole
  across the body); a thresh override did not help.
- Fix: model the background per row (or per column) from the opposite border pixels. I wrote this in
  `prep_ref.py` (10 lines). Add `bg="rowwise"` to `silhouette_mask`.

## 5. Views `front/side/end` assume a flat-lying object (medium)

- First run used `--view front` on an upright Z-up mug, got IoU 0.26 and a disc-shaped model
  mask (a top view). The docstring says front = X/Y seen from +Z, the SKILL.md example uses only
  `front` and never says that Z-up objects need `side`.
- Fix: one sentence in blender-reference-matching: "front = top-down plan; for a standing object
  use `--view side` (X right, Z up)". Rename or alias `front` to `top`.

## 6. `--save-mask` documented as a flag but needs a value (low)

- `--save-mask` alone: `bad argument near '--save-mask'; see the file header`. The header text
  lists it without a value. Fix: header `--save-mask PATH`.

## 7. No ceramic, glaze or liquid recipe (medium)

- blender-recipes has paint-glass (car paint, window glass, tumbler) but nothing for glazed
  ceramic, coffee, tea, water surfaces or a meniscus. I wrote `ceramic_material` (glaze thickness
  noise, iron speckle, unglazed foot by Object-Z, coat + orange-peel on Coat Normal, throwing-ring
  bump) and `coffee_material` (radial crema ring wobbled by noise, Voronoi bubbles, soft film, bubble
  dome bump) in `art/benchmark/mug/build.py`; both bake with the standard pipeline. Worth promoting
  to `recipes/ceramic_liquid.py` plus a note. Honest game handling of liquids: no refraction in
  glTF, so the surface is baked base color + roughness + normal, which is what the recipe
  should state (`build_tumbler` implies a real glass volume that cannot ship).

## 8. Product-light guidance is contradictory (medium)

- lookdev.studio('product') at default strength blew the white glaze out: appearance said
  `OVERALL BRIGHT: 25 L* lighter` and `TOO FLAT (contrast 0.34x)`; the coffee reflected a white
  interior and read milky (the SKILL notes "milky veil" only for dark clear coats). A white
  object needs strength about 0.2-0.35 plus a small strip light, not 1.0. The skill never says
  strength is relative to a light-meter-free scene; add a table: white 0.2-0.35, mid 0.5, dark 1.0.
- The appearance hint "GLOSS TOO WEAK (highlight area 0.17x)" cannot be satisfied for a plain
  glazed cylinder compared with a faceted/ribbed photo mug: the photo's highlight area comes from
  form. The hint should say "check that the reference has the same form" when silhouette detail differs.

## 9. `appearance.report` needs an alpha render with NO floor (low)

- The side render with a floor plane has alpha 1 everywhere, so the "model mask" was the whole
  frame and the report was nonsense (swatches of floor). The SKILL line "Render with
  film_transparent = True; the alpha is the model mask" omits "hide the floor / shadow plane".
  Fix: add it, or accept `mask_model=appearance.visible_mask(scene, [objs])` in the example.

## 10. Bake pipeline: smooth, small asset, worked first time (positive, with two notes)

- `bake_high_to_low` + `export_glb` + `qa_glb.mjs`: 2.3k tris, 1 material, 112 KB, QA PASS first run
  (59 s). Notes: the exporter prints `More than one shader node tex image used for a texture`
  (documented, harmless); the triangle count I compute (2572) differs from qa_glb (2262) (cause not verified,
  probably the quad-to-tri conversion or the optimize step); the docs do not say which count is authoritative.
- Found by looking at the game render: a black dot where the handle top meets the wall (bake ray miss at
  the handle's open-end cap). `qa_glb.mjs` cannot see it; a pre-ship render of the GLB is the only check.
- Missing: guidance for choosing `extrusion` / `max_ray_distance` on a mm-scale object (I used
  3 mm / 9 mm); the defaults are 1% of the bbox diagonal, which is 1.1 mm here, and would miss
  the 1.3 mm meniscus relief.

## 11. Machine load makes the time-tier table optimistic (low)

- SKILL says draft 6-12 s; under load average 10 a 640 px close-up with DOF took 45-75 s and a
  review render 2-3x that. The table already warns "wall time doubles under load"; real factor
  was 4-6x. Prefer reporting CPU seconds (`timed_render_stats`).
