# art/benchmark/

Repeatable asset-building benchmarks (burger, car, cat, chair, house, lamp, mug, plant, room, sneaker, tree, watch) that exercise the `art/lib/blender` toolkit. Each folder has `build.py` (modeling), `ship.py` (optimize, QA, render, report) and a `SKILL_GAPS.md` of what the toolkit lacked.

Not shipped to the game: outputs go to temp folders.

## Files

- `<name>/build.py`: builds the model, from scratch or from a download
- `<name>/ship.py`: optimizes, QA-checks and renders it
- `<name>/report.json`: the last run's measurements
