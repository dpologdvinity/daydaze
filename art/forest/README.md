# art/forest/

Forest-trail GLBs from Quaternius nature packs.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/forest/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_forest.py`: convert the packs into small GLBs
- `realistic/`: a hyperrealistic golden-hour forest scene built and rendered headless (a skills test, not shipped)
