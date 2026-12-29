# art/animals/

Quaternius animals and fish as one small skinned GLB each.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/animals/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_animals.py`: convert each source and keep its animation
