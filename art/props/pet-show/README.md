# art/props/pet-show/

Build Juliana Mills' CC-BY gold trophy for the zoo at low, medium or high detail.

Run in headless Blender: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/props/pet-show/build_trophy.py -- <args>`; the script header lists its arguments. It uses the shared kitbash toolkit in `art/lib/blender`. Compress the exported GLBs with gltf-transform afterwards (see `art/props/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_trophy.py`: Build Juliana Mills' CC-BY-4.0 Sketchfab Gold Trophy for the zoo
