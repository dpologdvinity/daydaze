# art/doll/

Everything that makes the Daydaze doll, the game's avatar. The shipped 3D doll is built headlessly from MakeHuman's CC0 base by the scripts in `blender/`; the PNG folders here are the older 2D layered doll art. See the [art index](../README.md) for how asset scripts are run in general.

## 3D doll pipeline

All steps run from the repo root. `blender/` writes raw GLBs into the git-ignored `blender/.cache/out/`; the optimize step compresses them into `public/models/doll/`.

1. `bash art/doll/blender/fetch_makehuman.sh` downloads the pinned MakeHuman base mesh and morph targets. `python3 art/doll/blender/fetch_skin.py` fetches the CC0 skin texture (see [`blender/SKIN.md`](blender/SKIN.md)). `bash scripts/with-env.sh bash art/doll/blender/fetch_hair.sh` downloads the CC-BY Sketchfab hair `blender/refit_hair.py` refits into `local-assets/downloads/` (put `SKETCHFAB_API_TOKEN` in the repository's git-ignored `.env`, which `with-env.sh` loads; set `HAIR_DOWNLOADS` to use another folder).
2. `blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py` builds the body, rig (Mixamo's 52-bone skeleton), hair, outfits and shoes. Add `DOLL_SEX=male` for the `-m` files. Some hairstyles come from Quaternius's CC0 [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html) pack, which `blender/doll_hair.py` reads from `/tmp/ubc/`, and others from rendysix's CC-BY Hair Pack parts 1-3 (Sketchfab, linked in `docs/assets.md`), which `blender/pack_hair.py` reads from `/tmp/hair/` (`hair-pack-part-1/source/HairPackPT1.glb`, and the same for parts 2 and 3; set `HAIR_PACKS` to use another folder). Download and unpack all four packs there first.
3. `art/doll/blender/mocap.py` bakes Mixamo and Universal Animation Library clips onto the doll's skeleton and writes the clip catalog `src/game/dance/mocap.ts` (and `mocapSources.ts`). Run it again with `DOLL_SEX=male` for the male clip files (`anims*-m.glb`); that run opens `blender/.cache/rig-m.blend`, so do the `DOLL_SEX=male` run of step 2 first. Mixamo FBX files live in the git-ignored `mixamo/` at the repo root.
4. `bash scripts/optimize-doll.sh` compresses everything into `public/models/doll/`, with a simplified `-lo` twin of each worn part.

Rebuild the garment thumbnails when the catalog or garment meshes change.

```bash
blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/thumbs.py -- garments
```

Use Blender 5.3 or newer to import the optimized GLBs from step 4. The command
writes 192 px WebPs to `public/closet/`.

## Remote hair bake

The manually dispatched `Hair bake` workflow builds source-textured refit styles
on a GitHub runner. Select the branch containing the style's `refit_hair.STYLES`
entry, provide comma-separated style IDs and their matching folder names under
`hair/sketchfab/` on `original-assets`, and choose a body. The entries must
keep original maps and full near geometry. The workflow verifies the license
and every source file against `hair/SHA256SUMS`, then uploads near and far GLBs,
source commit and checksums, licenses, logs, and glTF inspection reports. Near
hair uses the optimizer’s original-resolution, original-encoding texture options;
only the distant twin receives the reduced atlas. Review
the source comparison and resulting models before adding them to the game.
The workflow does not commit its artifacts.

## Folders

| Folder or file | What it holds |
| --- | --- |
| `blender/` | The 3D build: scripts below ([README](blender/README.md)). |
| `bases/` | Eight 2D skin-tone base images (`base-porcelain` to `base-midnight`; [README](bases/README.md)). |
| `modular/` | 2D layer art: brows, lips, hair, jewelry and outfit images, each also as a `full-*` variant ([README](modular/README.md)). |
| `reference/` | Full-avatar and brow-and-lip combo reference images of the 2D look ([README](reference/README.md)). |
| `traits/` | 2D trait images and sheets; see its [README](traits/README.md). |
| `compositor.html` | Standalone browser page that stacks the 2D layers (`bases/`, `modular/`, `traits/transparent/`) on `template-doll-golden.png`. |
| `template-doll-golden.png` | The golden 2D base doll that the other layers register to. |

No code under `src/` loads the 2D folders; they feed `compositor.html` and the former 2D lounge prototype (removed from `archive/prototypes/2d-lounge/`).

## Scripts in `blender/`

| Script | Role |
| --- | --- |
| `build_doll.py` | Main build: body, rig, face UV projection, shape keys. |
| `proxies.py` | Fits MakeHuman `.mhclo` hair and clothes to the shaped body. |
| `doll_outfits.py` | Garments, swimsuits and shoes, with tuck shape keys; layers every top under every jacket (`under_outer`). |
| `garments.py`, `pin_community.py` | The downloaded tops, bottoms, dresses and outerwear (`src/garments.json`); pins a MakeHuman community item's files and checksums. |
| `doll_hair.py`, `strands.py`, `pack_hair.py` | Hair styles: MakeHuman community hair, strand cards, sculpted styles, and refits from downloaded hair packs. |
| `refit_hair.py`, `fetch_hair.sh` | Downloaded Sketchfab hair (CC-BY), fetched and refitted to the doll's head. |
| `carried.py` | The hand-carried bags (CC-BY Sketchfab models, fetched by `fetch_hair.sh`), bound rigidly to the right hand. |
| `hair_sheet.py` | Dev-only contact sheets of hair styles on both heads and three skin tones. |
| `skin_detail.py`, `fetch_skin.py` | Bake CC0 skin detail into the face atlas. |
| `prosthesis.py`, `wheelchair.py` | Fit the downloaded prosthetic leg and wheelchair to the doll. |
| `mocap.py`, `mocap_clips.py` | Bake clips onto the rig; `mocap_clips.py` is the clip tables. |
| `thumbs.py` | Renders the character creator's picture tiles into `public/closet/`. |
| `preview.py`, `anim_strip.py`, `source_strip.py`, `walk_strip.py`, `walk_check.py` | Dev-only renders and gait checks. |
| `skin_check.py`, `test_outfits.py`, `test_skin_detail.py`, `test_pin_community.py`, `test_clear_eyes.py` | Dev-only self-checks, run in Blender (`test_pin_community.py` in plain Python). `test_clear_eyes.py` checks that no hair hides the eyes on the styles `doll_hair.py` sweeps back (`CLEAR_EYES`). |
| `src/` | Rendered braid, twist and curl strips the built hair styles share; the footwear and garment source lists and Meshy-painted garment textures (`src/README.md`). |

## Node scripts in this folder

Run from the repo root with `node`; they post-process finished GLBs (sharp or gltf JSON surgery), after the Blender build and before optimizing.

| Script | Role |
| --- | --- |
| `hair-texture-variant.mjs` (+ `.test.mjs`) | Derives a GLB with textures capped at 1024 or 2048 px, keeping geometry and material data. |
| `restore-gltf-hair.mjs` | Transfers an authored glTF material onto an already-fitted full-resolution hairstyle. |
| `restore-proxy-hair.mjs` | Restores the original MakeHuman maps on full-geometry fitted hair GLBs. |
| `restore-barbarian-maps.py` | Restores Barbarian's three original map files after a trial conversion, retaining compressed geometry. |
| `split-large-hair-glb.py` | Moves complete compressed geometry ranges into an external companion binary without reducing model detail or texture fidelity. |
| `repaint-courier-jacket.mjs` | Repaints the fitted bomber into the courier reward jacket. |

## Subfolders

- [`blender/SKIN.md`](blender/SKIN.md): skin detail notes.
- [`blender/src/`](blender/src/README.md): downloaded source models.
- [`traits/`](traits/README.md): 2D trait images.

## Notes

- Set Blender shape keys to `value = 0` before export.
- Dev-only helpers read the raw build in `blender/.cache/out`, not `public/`.
- Credit every downloaded source (hijab, prosthesis, wheelchair, hair packs, Mixamo) in `docs/assets.md` and `src/game/core/credits.ts`.

### Dense Barbarian hair

The near sculpt retains all 1,732,431 distinct source triangles. The 25
extra index triangles in the source are duplicate face records removed
during import. The fitted scalp cap adds 680 triangles. The distant model
is built separately, so the crowd simplification never modifies the near
sculpt. The female and male distant copies retain 2,716 and 2,720
triangles respectively with their small texture atlases. If a trial
optimizer converted the source PNGs, restore them using
`restore-barbarian-maps.py <source textures directory> <near GLBs>`.
Run `restore-barbarian-maps.py --color-only <distant GLBs>` to match the
distant root tint and keep the silhouette opaque while retaining the smaller
texture maps.
Generate the texture-only 1k twins with `hair-texture-variant.mjs` before
running `split-large-hair-glb.py` on each near file and each 1k twin.
The generated content-addressed `-geometry.bin` companions must ship beside their GLBs;
the model URL and exact source geometry remain the same.
