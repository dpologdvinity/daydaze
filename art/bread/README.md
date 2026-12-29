# art/bread/

Individual baked goods cut out of one large CC-BY bakery pack.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/bread/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_bread.py`: cut, ground and export each item
- `inspect.py`: prints the pack's size and its empties' bounding boxes (helper)
