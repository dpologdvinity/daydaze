# art/benchmark/house/

Benchmark #6: two-story suburban house, DOWNLOAD path (Blender 5.3, headless). One folder of the repeatable asset benchmarks: it exercises the `art/lib/blender` toolkit end to end and records what the toolkit lacked in `SKILL_GAPS.md`. Not shipped to the game: outputs go to temp folders.

Run a script headless: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/benchmark/house/<script>.py -- <args>`; each script's header lists its arguments and inputs (downloads need keys, so run those through `bash scripts/with-env.sh`).

## Files

- `appearance_check.py`: Appearance report: shipped front-3/4 render against a Wikimedia Commons photo (never committed)
- `build.py`: Benchmark #6: two-story suburban house, DOWNLOAD path (Blender 5.3, headless)
- `recipe_build.py`: Benchmark #6, comparison path: the same house from the architecture recipe plus hand-added parts
- `ship.py`: Ship step for the house: build.py --stage ship (normalize 10 m wide, add window glass, planar dissolve,
- `SKILL_GAPS.md`: gaps the toolkit and skills had when building this asset, and how each was closed
- `report.json`: the last run's measurements (triangles, materials, IoU, QA result)
