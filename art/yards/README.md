# art/yards/

Block-yard props (dumpster, fences, trash bag, court) from CC0 Poly Pizza models.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/yards/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_yards.py`: size, thin and export each prop
- `inspect.py`: prints each downloaded GLB's size in meters (helper)
