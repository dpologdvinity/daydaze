# art/props/home-cooking/

Convert licensed Sketchfab dishes (toast, salads, soups, tart and others) to grounded, distance-detail models.

Run in headless Blender: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/props/home-cooking/build_dish.py -- <args>`; the script header lists its arguments. It uses the shared kitbash toolkit in `art/lib/blender`. Compress the exported GLBs with gltf-transform afterwards (see `art/props/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_dish.py`: Convert licensed Sketchfab foods to grounded, distance-detail dish models
