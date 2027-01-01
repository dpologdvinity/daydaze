# Asset preservation workflow and LOD audit

Snapshot of the `original-assets` archive convention, the shipped
`public/models/` inventory, and the remaining code-level `useDetail()` gaps
tracked by `#1388`.

- Game branch snapshot: `origin/main` at `475d0f101` (`2026-12-27`)
- Archive branch snapshot: `origin/original-assets` at `f80362a47` (`2026-12-31`)

## `original-assets` branch workflow

Every downloaded model, texture, animation, or recording that is permitted to be
redistributed is archived unmodified on the remote `original-assets` branch
before conversion, fitting, or optimization.

### Top-level layout (`f80362a47`)

`origin/original-assets` currently holds 5,213 files (2 root metadata files plus
13 asset directories):

| Entry         | Files | Purpose                                                                                                                         |
| ------------- | ----: | ------------------------------------------------------------------------------------------------------------------------------- |
| `README.md`   |     1 | Root index of sources, creators, licenses, and links to subdirectory indexes                                                    |
| `SHA256SUMS`  |     1 | Root SHA-256 manifest (28 entries covering root-indexed files; subdirectories also keep local manifests where needed)           |
| `makehuman/`  | 3,194 | Byte-for-byte MakeHuman community wardrobe/pack sources, `README.md`, and `SOURCES.tsv`                                         |
| `hair/`       |   586 | Hair source packages, license records, and per-file checksums (`hair/README.md`)                                                |
| `sketchfab/`  |   341 | Unchanged Sketchfab glTF ZIPs (geometry, textures, bundled license) grouped by batch, e.g. `sketchfab/city-hobbies-2026-12-24/` |
| `freesound/`  |   167 | Downloaded Freesound recordings and attribution/source metadata                                                                 |
| `meshy/`      |   695 | Meshy generation outputs and their prompts (`meshy/README.md`)                                                                  |
| `audio/`      |   181 | Fight, transit, vendor, and impact audio sources (`audio/fight/README.md`, `audio/transit/README.md`)                           |
| `green-haze/` |    20 | Unmodified Green Haze source assets                                                                                             |
| `home-grow/`  |    14 | Unmodified apartment grow-station source assets                                                                                 |
| `boxing/`     |     3 | `boxing-ring.glb`, `boxing-gloves.zip`, `punching-bag.zip`                                                                      |
| `freepd/`     |     3 | FreePD music/audio sources                                                                                                      |
| `transit/`    |     3 | `metro-card-machine.zip`, `train-ticket-machine.zip`, `briefcase.zip`                                                           |
| `animations/` |     2 | Uncompressed retargeted doll animation GLBs (Mixamo source FBXs stay local)                                                     |
| `hospital/`   |     2 | `hospital-bed.zip`, `prescription.zip`                                                                                          |

### Folder naming and metadata conventions

- Place each asset in the matching top-level family directory (or a dated batch
  directory under `sketchfab/<batch>-YYYY-MM-DD/` for multi-asset Sketchfab
  imports). Keep the original archive filename or a clear kebab-case slug.
- Keep original bundled textures, proxy definitions, and license/attribution
  files untouched inside the archive (for Sketchfab, commit the original ZIP).
- Update `README.md` (at root or in the subdirectory's own `README.md`) with the
  source URL, creator, license, and relationship to the shipped file(s) under
  `public/`.
- Append SHA-256 digests to `SHA256SUMS` (or the subdirectory manifest used by
  that family) using repo-relative paths.
- Record the shipped asset in both `docs/assets.md` and `src/game/core/credits.ts` on
  the game branch.

### Standing requirements for every import (owner, 2026-12-23, #1388)

These apply to every future import; a PR that brings in a model, texture,
animation or sound checks each one:

1. **Preserve the original.** Archive the unmodified download on
   `original-assets` before converting it, with source, creator, license,
   SHA-256 and how it relates to the shipped files (see above). Restricted
   licenses stay local, with a README note.
2. **Close range is full detail.** The near model keeps the source geometry and
   its original textures; never decimate or thin it to fit a triangle ceiling.
   Reduced variants (`-lo`, `-far`, `-1k`) exist only for distance and the low
   detail, and are added next to the near file, not instead of it.
3. **Switching is wired and tested.** Select variants through `useDetail()`
   (High-quality models setting, any preset), keep far variants for crowds and
   distance, and test that low, high and ultra pick the right file.
4. **Audit, then split.** When a family turns out to be reduced or unarchived,
   file one child issue per large re-import or archive batch (linked to #1388)
   rather than re-importing inline.

### Archive coverage gaps (2026-12-31)

Found by comparing every URL in `src/game/core/credits.ts` with the ids and
source names on the branch. Covered: MakeHuman wardrobe, hair, Meshy outputs,
Freesound and the audio packs, the apartment, hospital, boxing and transit
props, and 115 of 190 Sketchfab models. Not yet archived:

| Source                                          | Credits | Tracked in |
| ----------------------------------------------- | ------: | ---------- |
| Sketchfab models missing from `sketchfab/`      |      75 | #2312      |
| Poly Pizza, Kenney, Quaternius, OpenGameArt     |     126 | #2313      |
| Poly Haven and ambientCG models, textures, HDRI |     238 | #2314      |

### Restricted assets (local-only handling)

Do not commit files whose license forbids redistribution (for example Mixamo
source FBXs, NC/ND downloads, or Sketchfab Standard licenses). Keep the
original locally in the owner's download directory, document the source and
terms in the archive README, and commit only the permitted derived form (such
as the uncompressed retargeted doll GLBs in `animations/fight/`).

### Checksum verification before optimizing

Before running Blender conversion or `gltf-transform optimize`, verify the
downloaded source against the archive manifest:

```bash
sha256sum -c SHA256SUMS
```

When working in a subdirectory that maintains its own checksum file, run the
same check from that directory before importing, and verify newly added entries
with `sha256sum <path>` before committing them to `original-assets`.

## `public/models/` LOD snapshot (`origin/main` at `475d0f101`)

`public/models/` contains 4,205 files, of which **4,192 are `.glb` files** across
**46 top-level families**.

Column definitions:

- **Total GLBs**: `.glb` count in the family directory.
- **`base+hi+lo`**: 3-tier sets (`<name>.glb`, `<name>-hi.glb`, `<name>-lo.glb`).
- **`base+hi`**: 2-tier sets with a high-detail variant (`<name>.glb`, `<name>-hi.glb`).
- **`base+lo`**: 2-tier sets with a low-detail variant (`<name>.glb`, `<name>-lo.glb`).
- **`far+near`**: Crowd pairs (`<name>-far.glb`, `<name>-near.glb`).
- **`far` only**: Crowd far-only variants (`<name>-far.glb`).
- **`near` only**: Crowd near-only variants (`<name>-near.glb`).
- **Single-res**: Files with no `-hi`, `-lo`, `-far`, or `-near` twin.

| Family         | Total GLBs | `base+hi+lo` | `base+hi` | `base+lo` | `far+near` | `far` only | `near` only | Single-res |
| -------------- | ---------: | -----------: | --------: | --------: | ---------: | ---------: | ----------: | ---------: |
| `animals`      |         54 |            0 |         0 |         0 |          0 |          0 |           0 |         54 |
| `bakery`       |         12 |            0 |         0 |         0 |          0 |          0 |           0 |         12 |
| `beach`        |         21 |            0 |         0 |         0 |          0 |          0 |           0 |         21 |
| `beachside`    |          3 |            0 |         0 |         0 |          0 |          0 |           0 |          3 |
| `boxing`       |          5 |            0 |         2 |         0 |          0 |          0 |           0 |          1 |
| `butterfly`    |          1 |            0 |         0 |         0 |          0 |          0 |           0 |          1 |
| `cars`         |         18 |            0 |         0 |         9 |          0 |          0 |           0 |          0 |
| `city-dream`   |         14 |            0 |         0 |         6 |          0 |          0 |           0 |          2 |
| `city-hobbies` |         15 |            0 |         0 |         0 |          0 |          0 |           0 |         15 |
| `courier`      |          6 |            0 |         0 |         2 |          0 |          0 |           0 |          2 |
| `cove`         |          2 |            0 |         0 |         0 |          0 |          0 |           0 |          2 |
| `crowd`        |         27 |            0 |         0 |         0 |          4 |         15 |           4 |          0 |
| `doll`         |      3,045 |          106 |        10 |     1,188 |          0 |          0 |           0 |        331 |
| `el`           |          2 |            0 |         0 |         0 |          0 |          0 |           0 |          2 |
| `fair`         |         12 |            0 |         0 |         0 |          0 |          0 |           0 |         12 |
| `farm`         |         44 |            0 |         0 |         0 |          0 |          0 |           0 |         44 |
| `florist`      |          3 |            0 |         0 |         0 |          0 |          0 |           0 |          3 |
| `food`         |         57 |            0 |         0 |         0 |          0 |          0 |           0 |         57 |
| `forest`       |         24 |            0 |         0 |         0 |          0 |          0 |           0 |         24 |
| `garden`       |         42 |            0 |         0 |         6 |          0 |          0 |           0 |         30 |
| `green-haze`   |          3 |            0 |         0 |         0 |          0 |          0 |           0 |          3 |
| `hobbies`      |         90 |            0 |         0 |         0 |          0 |          0 |           0 |         90 |
| `home`         |         53 |            0 |         0 |         0 |          0 |          0 |           0 |         53 |
| `home-grow`    |          3 |            0 |         0 |         0 |          0 |          0 |           0 |          3 |
| `hospital`     |          2 |            0 |         0 |         0 |          0 |          0 |           0 |          2 |
| `marina`       |          4 |            0 |         0 |         0 |          0 |          0 |           0 |          4 |
| `meshy`        |        284 |            0 |         0 |        53 |          0 |          0 |           0 |        178 |
| `nature`       |         65 |            0 |         0 |        31 |          0 |          0 |           0 |          3 |
| `nightlife`    |         46 |            0 |         0 |         0 |          0 |          0 |           0 |         46 |
| `ocean`        |          2 |            0 |         0 |         0 |          0 |          0 |           0 |          2 |
| `opponents`    |          5 |            0 |         0 |         2 |          0 |          0 |           0 |          1 |
| `park`         |         20 |            0 |         0 |         1 |          0 |          0 |           0 |         18 |
| `props`        |         68 |            0 |         0 |         0 |          0 |          0 |           0 |         68 |
| `seasons`      |          4 |            0 |         0 |         0 |          0 |          0 |           0 |          4 |
| `ships`        |          5 |            0 |         0 |         1 |          0 |          0 |           0 |          3 |
| `shops`        |         30 |            0 |         0 |         0 |          0 |          0 |           0 |         30 |
| `showroom`     |          2 |            0 |         0 |         0 |          0 |          0 |           0 |          2 |
| `space`        |          2 |            0 |         0 |         0 |          0 |          0 |           0 |          2 |
| `speedway`     |         16 |            0 |         0 |         0 |          0 |          0 |           0 |         16 |
| `street`       |         37 |            0 |         0 |        10 |          0 |          0 |           0 |         17 |
| `suburbia`     |         14 |            0 |         0 |         0 |          0 |          0 |           0 |         14 |
| `transit`      |          6 |            0 |         0 |         3 |          0 |          0 |           0 |          0 |
| `vendors`      |          2 |            0 |         0 |         0 |          0 |          0 |           0 |          2 |
| `water`        |          8 |            0 |         0 |         0 |          0 |          0 |           0 |          8 |
| `yards`        |          5 |            0 |         0 |         0 |          0 |          0 |           0 |          5 |
| `zoo`          |          9 |            0 |         0 |         0 |          0 |          0 |           0 |          9 |
| **Total**      |  **4,192** |      **106** |    **12** | **1,312** |      **4** |     **15** |       **4** |  **1,199** |

Notes:

- Check: `106*3 + 12*2 + 1312*2 + 4*2 + 15 + 4 + 1199 = 4,192`.
- `boxing` `base+hi` sets are `boxing-gloves` and `punching-bag`.
- `doll` `base+hi` (no `-lo` twin) covers 5 jewelry items × 2 rigs (`-m`).
- `crowd` `near`-only files are `female-b-idle-near.glb`,
  `female-d-idle-near.glb`, `male-c-idle-near.glb`, and `male-e-idle-near.glb`.
- Single-res families include authored `*-low`/`*-medium`/`*-high` variants
  (such as `city-hobbies/`), `*-hq` variants (such as `home-grow/`), and
  intentionally full-density props; compare against `original-assets` before
  assuming a re-import is needed.

## Model detail selection

The **High-quality models** setting selects available `-hi` doll, garment,
and jewelry files on any preset. Grow station models also follow this setting.
Static city finds, hobby props, farm crops, and zoo models adjust with camera
distance. With the setting enabled, Performance uses Balanced model distances
and Realistic keeps its wider distances. With the setting disabled, those props
use Performance model distances. All three presets retain their far variants.

## Remaining source comparisons

Compare single-resolution and unpaired crowd assets against
`origin/original-assets` and `local-assets/` before scheduling re-imports.
Import and archive missing high-detail sources by family. The single-resolution
family comparison is tracked in #2315, vehicles in #1386 and hair fidelity
in #1369, #1379, and #1384.

## City hobby source comparison

The five shipped `public/models/city-hobbies/` props were compared with their
[archived Sketchfab ZIPs](https://github.com/dpologdvinity/daydaze/tree/original-assets/sketchfab/city-hobbies-2026-12-24).
Triangle counts come from the glTF primitives referenced by mesh nodes. Map
sizes come from the original images and the images embedded in the high GLBs.

| Prop           | Source triangles | High    | Medium | Low    | Source maps | High maps |
| -------------- | ---------------- | ------- | ------ | ------ | ----------- | --------- |
| Antique table  | 15,979           | 15,979  | 7,999  | 4,499  | 2K          | 2K        |
| Driftwood      | 40,000           | 40,000  | 8,000  | 4,500  | 4K          | 2K        |
| Baluster vase  | 149,999          | 149,999 | 34,999 | 15,998 | 4K          | 2K        |
| Instant camera | 14,990           | 14,990  | 8,000  | 4,500  | 2K          | 2K        |
| Telescope      | 3,232            | 3,232   | 3,232  | 3,232  | 1K          | 1K        |

All five high models keep the source triangle count. The telescope fits the
geometry budget at every level. Driftwood and vase each have three 4K source
maps capped at 2K by `art/props/city-hobbies/build_prop.py`. For those two props,
compare close views and measure GPU texture memory before changing the cap.

## Hair texture twins (`-1k`, #1176)

Near hair ships at its authored map size (`scripts/optimize-doll.sh` keeps it:
bob 3600 px, slick-pony 4096 px). That is the file the `high` model detail
wears, so the high and ultra tiers already get the sharpest maps. Left alone,
the low detail would download and upload those too (about 200 MB of GPU
texture memory for one bob). `node scripts/hair-low-textures.mjs` therefore
writes `hair-<id>[-m]-1k.glb` for every near hair with a map over 1024 px (18
styles, both builds): the same geometry with every map capped at 1024 px,
never upscaled. `hairTextureUrl()` (`src/client/avatar/human/hairTexture.ts`)
picks it when `useDetail()` is `low`; the far `-lo` twins are unchanged.
Rerun the script after rebuilding the doll, and add a new style to
`HAIR_WITH_LOW_TEXTURES` (a test checks the list against the files).

Decoded GPU texture memory (with mipmaps), per hair:

| Style      | high / ultra |   low |
| ---------- | -----------: | ----: |
| bob        |       208 MB | 27 MB |
| slick-pony |        91 MB | 11 MB |
| top-knot   |       112 MB | 32 MB |
| puffs      |        53 MB | 21 MB |
