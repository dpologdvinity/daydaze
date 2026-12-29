# art/vending/

The vending machine from a CC-BY download, repainted per machine color.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/vending/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_vending.py`: repaint textures and export
- `inspect.py`: prints the imported GLB's size and materials (helper)
