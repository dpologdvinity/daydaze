# art/food/

Food props from Quaternius packs and the hex-tile floor of a bistro room.

Run `bash art/food/build.sh [PACK_DIR]`; the `.mjs` and `.ts` files run with `node`.

## Files

- `build.py`: convert selected food FBXs to single-material vertex-colored GLBs
- `build.sh`: wrapper: Blender step, then gltf-transform optimize into `public/models/props/`
- `compose-hex-floor.ts`: composes the black-and-white hexagon floor texture
- `fetch_wave3_models.mjs`: downloads and optimizes Poly Haven furniture for the third-wave food rooms
