# art/props/city-hobbies/

Export three static detail levels (high, medium, low) of an archived Sketchfab city hobby prop.

Run in headless Blender: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/props/city-hobbies/build_prop.py -- <args>`; the script header lists its arguments. It uses the shared kitbash toolkit in `art/lib/blender`. Compress the exported GLBs with gltf-transform afterwards (see `art/props/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_prop.py`: Export three static detail levels from an archived city hobby source
