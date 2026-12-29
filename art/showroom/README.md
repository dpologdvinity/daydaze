# art/showroom/

The dealership's showpiece cars, built from CC-BY downloads.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/showroom/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_showpieces.py`: strip and export the showpieces
- `inspect_blend.py`: lists a .blend's meshes (helper)
- `preview.py`: Workbench preview renders of a .blend (helper)
