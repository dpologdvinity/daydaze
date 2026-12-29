# art/city/

Dream-city architecture, landmarks, garden assets, the El train and street/facade kits.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/city/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_dream_city.py`: procedural celestial-garden buildings with LODs
- `convert_dream_landmarks.py`: normalize three licensed landmark downloads
- `pack_dream_landmarks.py`: compress them and write cost receipts
- `pack_garden_assets.py`: compact the owner's garden downloads
- `street_kit.py, facade_bays.py, trim_kit.py`: kits from Quaternius' Downtown City MegaKit
- `el_train.py`: the El's train cars
- `sources/`: provenance archives and notes (data)
