# art/fair/

Fairground and amusement park models: downloaded Sketchfab rides and the kiddie train.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/fair/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_fair.py`: normalize the fairground's downloaded models
- `build_train.py`: build the kiddie train from Quaternius' Train Pack
- `import_instant_camera.sh`: normalize and compress the instant camera prop
