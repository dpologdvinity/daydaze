# art/benchmark/lamp/

Build the articulated desk lamp: a game-ready GLB with a posable node hierarchy. One folder of the repeatable asset benchmarks: it exercises the `art/lib/blender` toolkit end to end and records what the toolkit lacked in `SKILL_GAPS.md`. Not shipped to the game: outputs go to temp folders.

Run a script headless: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/benchmark/lamp/<script>.py -- <args>`; each script's header lists its arguments and inputs (downloads need keys, so run those through `bash scripts/with-env.sh`).

## Files

- `appear.py`: Appearance report of the lamp render against a real photo (Wikimedia Commons, CC0)
- `build.py`: Build the articulated desk lamp: a game-ready GLB with a posable node hierarchy
- `explore.py`: Explore step: import a downloaded lamp, print per-part stats, render a preview
- `posetest.py`: Pose test: load the shipped GLB, bend two joints, compare with the pre-export pose
- `render.py`: Render helpers for the lamp benchmark (studio and dark-room views, joint close-ups)
- `ship.py`: Ship the articulated desk lamp end to end: asset id -> game-ready GLB -> QA -> pose test
- `SKILL_GAPS.md`: gaps the toolkit and skills had when building this asset, and how each was closed
- `report.json`: the last run's measurements (triangles, materials, IoU, QA result)
