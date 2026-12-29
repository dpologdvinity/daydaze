# art/benchmark/chair/

Benchmark: mid-back office task chair (generic, no logos), built from scratch. One folder of the repeatable asset benchmarks: it exercises the `art/lib/blender` toolkit end to end and records what the toolkit lacked in `SKILL_GAPS.md`. Not shipped to the game: outputs go to temp folders.

Run a script headless: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/benchmark/chair/<script>.py -- <args>`; each script's header lists its arguments and inputs (downloads need keys, so run those through `bash scripts/with-env.sh`).

## Files

- `build.py`: Benchmark: mid-back office task chair (generic, no logos), built from scratch
- `ship.py`: Ship stage of the chair benchmark: UV, high-to-low bake, GLB export + optimize, QA, final renders, appearance
- `stages.py`: Stages for the chair benchmark: preview renders (geo) and ship (bake, export, QA, final renders)
- `SKILL_GAPS.md`: gaps the toolkit and skills had when building this asset, and how each was closed
- `report.json`: the last run's measurements (triangles, materials, IoU, QA result)
