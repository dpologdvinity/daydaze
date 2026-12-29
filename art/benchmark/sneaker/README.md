# art/benchmark/sneaker/

Running sneaker (generic low-profile trainer) built from a calibrated side profile, headless Blender 5.3. One folder of the repeatable asset benchmarks: it exercises the `art/lib/blender` toolkit end to end and records what the toolkit lacked in `SKILL_GAPS.md`. Not shipped to the game: outputs go to temp folders.

Run a script headless: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/benchmark/sneaker/<script>.py -- <args>`; each script's header lists its arguments and inputs (downloads need keys, so run those through `bash scripts/with-env.sh`).

## Files

- `appraise.py`: Appearance report: cut-out side render vs the flipped reference photo (mask = traced outline)
- `build.py`: Running sneaker (generic low-profile trainer) built from a calibrated side profile, headless Blender 5.3
- `grid.py`: Draw a labeled pixel grid (and optional polygon) on a photo crop so outline points can be read off
- `measure.py`: Silhouette IoU of the sneaker's side view against the traced reference outline
- `prep_ref.py`: Flip the side-profile reference so the toe points to +X and extract its silhouette mask
- `render.py`: Product renders (side, three-quarter, lace close-up) of the shipped sneaker GLB
- `ship.py`: Bake the high-poly sneaker onto a game mesh, export the GLB, save a .blend for renders
- `SKILL_GAPS.md`: gaps the toolkit and skills had when building this asset, and how each was closed
- `ref_outline.json`: hand-traced reference outline (side view) that `measure.py` rasterizes
- `report.json`: the last run's measurements (triangles, materials, IoU, QA result)
