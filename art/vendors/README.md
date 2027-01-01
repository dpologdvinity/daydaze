# art/vendors/

Food van, traffic cone and cart restyled from Kenney and Quaternius downloads.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/vendors/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build.py`: restyle and merge; takes source, output and kind arguments (see `scripts/imports/import-vendors.sh`)
