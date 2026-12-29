# art/speedway/

Assets for the Daytona-style speedway oval: cars, crowd, pit crew and the Kenney racing kit.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/speedway/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_speedway_assets.py`: build and optimize all speedway GLBs
