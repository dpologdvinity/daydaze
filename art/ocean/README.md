# art/ocean/

Reef props, sea life and beach gulls.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/ocean/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `fetch_ocean.py`: downloads Poly Pizza models (plain Python, records licenses)
- `build_ocean.py`: normalizes and exports the reef and gull GLBs
