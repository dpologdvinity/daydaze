# art/doll/blender/

The headless Blender scripts that build the 3D doll. Run them from the repo root as `blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/<script>.py` (arguments after `--`). Raw output lands in the git-ignored `.cache/out/`; `scripts/optimize-doll.sh` then writes `public/models/doll/`. The full step order and the script table are in the [doll README](../README.md).

## Key files

- `build_doll.py`: main build (body, rig, face UVs, shape keys); calls the garment, hair and accessory modules below.
- `proxies.py`: fits MakeHuman `.mhclo` clothes and hair to the shaped body.
- `doll_outfits.py`, `garments.py`, `footwear.py`, `fitted_hats.py`: clothes, shoes and hats.
- `doll_hair.py`, `strands.py`, `hair_built.py`, `hair_roots.py`, `refit_hair.py`, `pack_hair.py`, `hair_pieces.py`: hair.
- `jewelry.py`, `jewelry_shapes.py`, `accessories.py`, `eyewear.py`, `eyelashes.py`, `carried.py`: worn extras.
- `mocap.py`, `mocap_clips.py`: bake Mixamo clips onto the rig.
- `thumbs.py`, `thumbnail_hair.py`: closet picture tiles.
- `fetch_*.sh`, `fetch_*.py`, `import_zip_pack.py`, `pin_community.py`: download and pin sources.
- `preview.py`, `hair_sheet.py`, `anim_strip.py`, `walk_*.py`, `skin_check.py`: dev-only renders and checks.
- `test_*.py`: self-checks (most run in Blender, a few in plain Python; each header says which).
- `src/`: source lists and textures ([README](src/README.md)). `SKIN.md`: skin detail notes.

## Wardrobe fit checks

The expanded swim slot reuses the fitted wardrobe meshes listed by `swimAssets` in `src/game/avatar/look.ts`. Entries marked `swim` in `src/garments.json` retain their waistbands outside the body and fit the sparse cloth against the rest and figure shapes. The knee- and ankle-length helper skirts also transfer their lower-panel weights to the shin bones so the cloth can bend at the knee. The Blender self-check is `test_outfits.py`.

The bathrobe and pajama top use pinned community sources from the [original asset archive](https://github.com/dpologdvinity/daydaze/tree/original-assets/makehuman/community-236). The CC0 MakeHuman work suit already contains a raised bib and shoulder straps, with a shirt underneath, so the closet calls it bib overalls. The Filipiniana terno is a matching-color preset of the existing butterfly-sleeve blouse and full-length skirt.
