# art/props/farm-crops/

Build three distance-detail versions of a licensed mature field crop (carrot, tomato, corn, wheat).

Run in headless Blender: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/props/farm-crops/build_crop.py -- <args>`; the script header lists its arguments. It uses the shared kitbash toolkit in `art/lib/blender`. Compress the exported GLBs with gltf-transform afterwards (see `art/props/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_crop.py`: Build three distance-detail versions of a licensed mature field crop
