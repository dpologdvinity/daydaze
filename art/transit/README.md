# art/transit/

Bus, van and bus stop converted to single-material vertex-colored glTF, +X forward.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/transit/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `import.py`: the converter
