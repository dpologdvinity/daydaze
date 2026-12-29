# art/lib/blender/

The shared toolkit for building and shipping assets: acquire and decide (find downloads), kitbash and optimize_model (normalize and fit a budget), bake and export pipelines, QA, appearance and reference-photo matching, procedural nature generators and material recipes.

Blender 5.3 is assumed. Tests: `blender --background --factory-startup --python art/lib/blender/test_<name>.py`; stdlib-only ones run with `python3 art/lib/blender/test_<name>.py`.

## Files

- `acquire.py, decide.py, commons.py`: search and fetch free models, textures and reference photos (stdlib only)
- `kitbash.py, scene_kit.py, parts.py`: import, normalize, recolor, assemble and parametric parts
- `optimize_model.py`: one-call optimizer to a budgeted GLB
- `bake_pipeline.py, export_pipeline.py`: high-to-low bake, LOD and glTF export
- `qa_glb.mjs`: headless GLB QA with the game's loader stack
- `ref_match.py, ref_check.py, appearance.py`: measure a model against reference photos
- `render_rig.py, fast_preview.py, lookdev.py`: studio renders and fast preview tiers
- `organic*.py, foliage_cards.py`: rocks, ground, foliage, sky generators
- `api_probe.py`: asks a running Blender about its API
- `recipes/`: tested material and model recipes
- `test_*.py`: self-tests: run the ones with Blender headless, the rest with `python3`
