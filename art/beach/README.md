# art/beach/

Beach diorama pieces (sun bed, umbrella, towel) cut from a downloaded diorama for the water park deck and hotel rooftop.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/beach/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_diorama.py`: straighten, fit, vertex-color and export each piece
