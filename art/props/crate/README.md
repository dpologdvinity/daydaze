# art/props/crate/

Hero prop drill: a high-poly wooden crate with riveted bands baked onto a ~500-triangle mesh, through the shared bake, export, optimize and QA pipeline.

Run in headless Blender: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/props/crate/build_crate.py -- <args>`; the script header lists its arguments. It uses the shared kitbash toolkit in `art/lib/blender`. Compress the exported GLBs with gltf-transform afterwards (see `art/props/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_crate.py`: Hero prop drill: a wooden crate with riveted metal bands, built twice
