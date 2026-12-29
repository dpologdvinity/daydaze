# art/home/

Apartment furniture, one GLB per piece.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/home/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_home.py`: import the furniture packs' FBXs, normalize and export
