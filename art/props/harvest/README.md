# art/props/harvest/

Convert Katydid's CC-BY fruit-and-vegetable basket at low, medium or high detail.

Run in headless Blender: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/props/harvest/build_basket.py -- <args>`; the script header lists its arguments. It uses the shared kitbash toolkit in `art/lib/blender`. Compress the exported GLBs with gltf-transform afterwards (see `art/props/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_basket.py`: Convert Katydid's CC-BY-4.0 Sketchfab fruit-and-vegetable basket
