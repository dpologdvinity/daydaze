# art/benchmark/tree/

Benchmark: mature oak tree (leaf-card canopy), DOWNLOADED then adapted for the game. One folder of the repeatable asset benchmarks: it exercises the `art/lib/blender` toolkit end to end and records what the toolkit lacked in `SKILL_GAPS.md`. Not shipped to the game: outputs go to temp folders.

Run a script headless: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/benchmark/tree/<script>.py -- <args>`; each script's header lists its arguments and inputs (downloads need keys, so run those through `bash scripts/with-env.sh`).

## Files

- `build.py`: Benchmark: mature oak tree (leaf-card canopy), DOWNLOADED then adapted for the game
- `ship.py`: Ship stage of the oak tree benchmark: optimize the raw GLBs, run qa_glb on each LOD, render, compare to a photo
- `SKILL_GAPS.md`: gaps the toolkit and skills had when building this asset, and how each was closed
- `report.json`: the last run's measurements (triangles, materials, IoU, QA result)
