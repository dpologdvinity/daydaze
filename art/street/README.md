# art/street/

Street furniture, street food vendors, markets and transit machines. Scripts come in pairs: a Blender `import_*`/`build_*` step and a `pack-*.sh` gltf-transform step.

Run a script headless: `blender --background --factory-startup --python-exit-code 1 --python art/street/<script>.py -- <args>`; each script's header lists its arguments. Compress the raw GLB with gltf-transform (see `art/README.md`). Sources and licenses are in `docs/assets.md`.

## Files

- `build_street.py`: lamps, signs, hydrant, trash can and similar
- `build_lo.py`: decimated -lo far twins for heavy furniture
- `build_real_shrubs.py`: scanned shrubs, planter and hydrant
- `build_market_table.py`: sidewalk food display table
- `import_*.py`: normalize owner-supplied Sketchfab food, trucks, plates and vendor details
- `pack_*.py, pack-*.sh`: optimize those into `public/models/meshy/street/` at two distances
- `pack-street-food-audio.sh`: vendor sound effects via ffmpeg
- `build_transit_machines.sh`: rebuild both ticket machines from the original-assets zips
- `transit_labels.mjs, strip_transit_normal.mjs, trim_gas_pump.mjs, reduce_food_lod.mjs`: glTF and texture touch-ups
- `weather_deck.py`: weathers the boardwalk deck texture
- `decimate_drinks_cart.py`: preserves the drinks cart's panels in its LOD
