# art/forest/realistic/

A procedural golden-hour forest scene (terrain, trail, trees, ferns, rocks, light shafts) built with the shared `art/lib/blender` generators.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/forest/realistic/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_realistic_forest.py`: builds and renders the scene
