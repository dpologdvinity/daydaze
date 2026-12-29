# art/guitar/

A generic double-cutaway electric guitar built from scratch, matched to reference photo measurements.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/guitar/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_guitar.py`: builds, bakes, renders and exports the guitar (flags after `--`)
- `trace_body.py`: traces the body outline from the front photo into millimeters
