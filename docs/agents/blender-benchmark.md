# Blender benchmark: can the agent make anything?

A fixed set of varied objects, each built by an agent that sees only the
vendored `blender-*` skills, the `art/lib/blender/` toolkit and the web. A
failure is a bug in the skills or the toolkit, not in the agent: fix the
skill, then rerun the task. Each task's measurements are
recorded in `art/benchmark/<task>/report.json` (see
[`art/benchmark/README.md`](../../art/benchmark/README.md)).

## Rules for every task

1. Decide first: `art/lib/blender/decide.py` (download or build). A free CC0
   model that scores well beats a model built from scratch (AGENTS.md:
   "Download, don't build"). Record the choice and why. Natural surfaces
   (rock, bark, soil, foliage, skin) look real only with photo-scanned PBR
   data: procedural-only versions scored 4 to 5 out of 10 in the first
   rounds. Use scanned maps or scanned models for the surface and keep
   procedural noise for variation.
2. Find 3+ real reference photos (license-checked, never committed).
3. Build or kitbash in headless Blender 5.3 from a script under
   `art/benchmark/<task>/build.py` (header comment, typed, ruff-clean).
4. Measure, do not eyeball: silhouette IoU against a reference view
   (`ref_match.py`), appearance report (`appearance.py`), then iterate.
5. Ship: low-poly game GLB through `bake_pipeline.py` and `qa_glb.mjs` must
   print QA PASS within the budget below.
6. Report: `art/benchmark/<task>/report.json` and renders in
   a temp folder.

## Budgets and pass line

| Item | Pass |
| --- | --- |
| Hero prop (guitar, chair, lamp, shoe, watch) | at most 8k triangles, at most 4 materials |
| Large scene piece (building, car, tree) | at most 25k triangles, at most 6 materials |
| GLB file after optimize | under 1.5 MB per asset |
| Silhouette IoU (where a calibrated reference view exists) | at least 0.95 |
| Appearance report | no color or gloss note above the "large" threshold |
| Judge score (1 to 10 against a photo) | at least 7 |

The judge is the main session: it looks at every render next to the reference
and scores it. A 7 means a viewer needs a second look to tell it from a photo
at game camera distance.

## Task list (twelve categories)

| # | Object | What it stresses |
| --- | --- | --- |
| 1 | Acoustic guitar | Curved body from a photo, wood grain, strings |
| 2 | Running sneaker | Organic soft form, mesh and rubber materials, stitching |
| 3 | Office chair | Mixed hard-surface parts, fabric, metal, symmetry |
| 4 | Ceramic mug with coffee | Glaze, liquid surface, tiny scale |
| 5 | Hatchback car | Vehicle body, glass, panel gaps, wheels |
| 6 | Two-story house | Architecture from a footprint, windows, roof, trim |
| 7 | Oak tree | Organic branching, bark, foliage cards, LODs |
| 8 | Potted plant | Foliage, ceramic, soil |
| 9 | Wristwatch | Small precise hard-surface, glass, metal, text-free dial |
| 10 | Desk lamp | Articulated parts, emissive bulb, metal |
| 11 | Cheeseburger | Food materials, subsurface, variation |
| 12 | Cat (low-poly, game-ready) | Character form, fur-by-texture, simple rig-ready topology |

Add a thirteenth when all twelve pass: an interior room (living room) built
from the passing parts.

## Loop

1. Run the tasks in batches of up to four agents at once.
2. Judge each result. For each failure write down: what looked wrong, which
   skill instruction (or missing instruction) caused it, and the fix.
3. Land the fix in the skill or toolkit, rerun only the failed tasks.
4. Stop when every task passes, or a task has failed three rounds and needs
   an owner decision (note it in `STEPS-FOR-OWNER.md`).
