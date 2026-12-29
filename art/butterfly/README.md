# art/butterfly/

The animated-free monarch butterfly used for instancing.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/butterfly/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_butterfly.py`: decimates the CC-BY monarch and exports it
