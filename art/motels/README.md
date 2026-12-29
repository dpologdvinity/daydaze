# art/motels/

Converts Quaternius building packs (CC0) to one GLB per building for the beachside and suburbia districts.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/motels/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_motels.py`: import each building FBX, normalize size and origin, export one GLB
