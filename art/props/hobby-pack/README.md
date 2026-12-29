# art/props/hobby-pack/

Build the game-ready hobby collectibles (tokens, pins, buttons, charms, stamps, postcards, fossils, camera, cooking and fishing props) from archived Sketchfab sources, with all three detail levels.

Run in headless Blender: `nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/props/hobby-pack/build_prop.py -- <args>`; the script header lists its arguments. It uses the shared kitbash toolkit in `art/lib/blender`. Compress the exported GLBs with gltf-transform afterwards (see `art/props/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_prop.py`: Build game-ready hobby props from the archived Sketchfab glTF sources
