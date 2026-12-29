# art/cars/

Quaternius and Sketchfab vehicles converted to game GLBs with paint, glass, trim, tire, rim and light material buckets.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/cars/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `import.py`: the converter
- `inspect_src.py`: lists a downloaded car's objects and bounds (helper)
- `preview.py`: renders a quick look at a built car (helper)
