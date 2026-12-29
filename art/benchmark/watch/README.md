# art/benchmark/watch/

Generic analog wristwatch (steel case, knurled bezel, domed crystal, navy dial, leather strap). One folder of the repeatable asset benchmarks: it exercises the `art/lib/blender` toolkit end to end and records what the toolkit lacked in `SKILL_GAPS.md`. Not shipped to the game: outputs go to temp folders.

Run a script headless: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/benchmark/watch/<script>.py -- <args>`; each script's header lists its arguments and inputs (downloads need keys, so run those through `bash scripts/with-env.sh`).

## Files

- `build.py`: Generic analog wristwatch (steel case, knurled bezel, domed crystal, navy dial, leather strap)
- `measure.py`: Measure the watch against references: spec-mask silhouette IoU and appearance vs a photo crop
- `render.py`: Render the watch (high or shipped GLB) in the product studio: front, three-quarter, macro
- `ship.py`: Ship step for the watch: bake high -> low atlas, export GLB, QA
- `SKILL_GAPS.md`: gaps the toolkit and skills had when building this asset, and how each was closed
- `report.json`: the last run's measurements (triangles, materials, IoU, QA result)
