# art/props/cooking/

Build Abby Crawford's CC-BY heirloom tomato scan at low, medium or high detail.

Run in headless Blender: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/props/cooking/build_tomato.py -- <args>`; the script header lists its arguments. It uses the shared kitbash toolkit in `art/lib/blender`. Compress the exported GLBs with gltf-transform afterwards (see `art/props/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_tomato.py`: Build Abby Crawford's CC-BY-4.0 Sketchfab Heirloom Tomato
