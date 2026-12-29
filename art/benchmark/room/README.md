# art/benchmark/room/

Benchmark 13: a furnished living room assembled from earlier benchmark GLBs plus downloads. One folder of the repeatable asset benchmarks: it exercises the `art/lib/blender` toolkit end to end and records what the toolkit lacked in `SKILL_GAPS.md`. Not shipped to the game: outputs go to temp folders.

Run a script headless: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/benchmark/room/<script>.py -- <args>`; each script's header lists its arguments and inputs (downloads need keys, so run those through `bash scripts/with-env.sh`).

## Files

- `appraise.py`: Appearance report of the room renders against a Wikimedia Commons interior photo (runs inside Blender for appearance.py)
- `build.py`: Benchmark 13: a furnished living room assembled from earlier benchmark GLBs plus downloads
- `ship.py`: Ship stage of the living-room benchmark: fetch, optimize, build the scene, QA, appearance, report.json
- `SKILL_GAPS.md`: gaps the toolkit and skills had when building this asset, and how each was closed
- `report.json`: the last run's measurements (triangles, materials, IoU, QA result)
