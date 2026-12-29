# art/benchmark/cat/

Benchmark #12: domestic cat, DOWNLOAD path, static AND skinned (Blender 5.3, headless). One folder of the repeatable asset benchmarks: it exercises the `art/lib/blender` toolkit end to end and records what the toolkit lacked in `SKILL_GAPS.md`. Not shipped to the game: outputs go to temp folders.

Run a script headless: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/benchmark/cat/<script>.py -- <args>`; each script's header lists its arguments and inputs (downloads need keys, so run those through `bash scripts/with-env.sh`).

## Files

- `build.py`: Benchmark #12: domestic cat, DOWNLOAD path, static AND skinned (Blender 5.3, headless)
- `cand.py`: Candidate comparison render: normalize each downloaded cat and render the same three views (Blender 5.3)
- `common.py`: Shared helpers for the cat benchmark (Blender 5.3, headless): load, normalize, three-view studio renders
- `diag.py`: Diagnosis render: import the raw and the optimized skinned GLB at rest pose, same face view (Blender 5.3)
- `diag2.py`: Diagnosis: weight sums and rest-pose displacement of the reimported skinned GLB body (Blender 5.3, headless)
- `inspect_src.py`: Helper: import a downloaded cat glTF, print its objects and normalized size (Blender 5.3, headless)
- `measure.py`: Ledger rows and appearance report for the cat benchmark (plain Python in Blender: appearance.py needs bpy's numpy)
- `refusal.py`: Records the exact error optimize_to_budget gives for the rigged Sphynx (Blender 5.3, headless); run to reproduce gap 1
- `ship.py`: Runs the whole cat chain from the asset ids to the GLBs, QA and renders (plain Python driver, no bpy)
- `SKILL_GAPS.md`: gaps the toolkit and skills had when building this asset, and how each was closed
- `report.json`: the last run's measurements (triangles, materials, IoU, QA result)
