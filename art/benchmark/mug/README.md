# art/benchmark/mug/

Benchmark #4: glazed ceramic mug with coffee (Blender 5.3, headless). One folder of the repeatable asset benchmarks: it exercises the `art/lib/blender` toolkit end to end and records what the toolkit lacked in `SKILL_GAPS.md`. Not shipped to the game: outputs go to temp folders.

Run a script headless: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/benchmark/mug/<script>.py -- <args>`; each script's header lists its arguments and inputs (downloads need keys, so run those through `bash scripts/with-env.sh`).

## Files

- `appearance_check.py`: Appearance report of the transparent side render against the reference photo crop
- `build.py`: Benchmark #4: glazed ceramic mug with coffee (Blender 5.3, headless)
- `measure.py`: Silhouette IoU of the mug against the prepped side-view mask WITHOUT hole filling
- `prep_ref.py`: Cut one mug's silhouette out of the multi-mug reference photo (reads pixels only)
- `SKILL_GAPS.md`: gaps the toolkit and skills had when building this asset, and how each was closed
- `report.json`: the last run's measurements (triangles, materials, IoU, QA result)
