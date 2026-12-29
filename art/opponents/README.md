# art/opponents/

Paintball and Laser Tag opponents from Quaternius' Universal Base Characters, with their animation clips.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/opponents/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_opponents.py`: cut the body into cloth pieces, fit a vest and export the rigged GLB
- `build_clips.py`: writes the opponents' clips from the Universal Animation Library
- `preview.py`: dev only: renders an opponent in a clip
