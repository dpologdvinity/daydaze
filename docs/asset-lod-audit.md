# Asset preservation workflow and LOD audit

Snapshot of the `original-assets` archive convention, the shipped
`public/models/` inventory, and the remaining code-level `useDetail()` gaps
tracked by `#1388`.

- Game branch snapshot: `origin/main` at `475d0f101` (`2026-12-27`)
- Archive branch snapshot: `origin/original-assets` at `3145a0e01`

## `original-assets` branch workflow

Every downloaded model, texture, animation, or recording that is permitted to be
redistributed is archived unmodified on the remote `original-assets` branch
before conversion, fitting, or optimization.

### Top-level layout (`3145a0e01`)

`origin/original-assets` currently holds 2,556 files (2 root metadata files plus
12 asset directories):

| Entry         | Files | Purpose                                                                                                                         |
| ------------- | ----: | ------------------------------------------------------------------------------------------------------------------------------- |
| `README.md`   |     1 | Root index of sources, creators, licenses, and links to subdirectory indexes                                                    |
| `SHA256SUMS`  |     1 | Root SHA-256 manifest (28 entries covering root-indexed files; subdirectories also keep local manifests where needed)           |
| `makehuman/`  | 1,409 | Byte-for-byte MakeHuman community wardrobe/pack sources, `README.md`, and `SOURCES.tsv`                                         |
| `hair/`       |   586 | Hair source packages, license records, and per-file checksums (`hair/README.md`)                                                |
| `sketchfab/`  |   296 | Unchanged Sketchfab glTF ZIPs (geometry, textures, bundled license) grouped by batch, e.g. `sketchfab/city-hobbies-2026-12-24/` |
| `freesound/`  |   129 | Downloaded Freesound recordings and attribution/source metadata                                                                 |
| `audio/`      |    87 | Fight, transit, vendor, and impact audio sources (`audio/fight/README.md`, `audio/transit/README.md`)                           |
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
- Record the shipped asset in both `docs/assets.md` and `src/game/credits.ts` on
  the game branch.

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

## Code-level `useDetail()` and `quality === "ultra"` gaps

The **High-quality models** toggle (`highDetail`) is exposed through
`useDetail()` in `src/client/world/quality.ts`. Four code paths still read
`useQuality()` directly or gate `-hi` assets to `quality === "ultra"`, bypassing
`highDetail`:

1. **`src/client/avatar/human/HumanDoll.tsx:1113-1116,1299,1455`**:
   - `Part` calls `highDetailUrl(url, quality === "ultra")` using `useQuality()`
     instead of `useDetail()`.
   - `Garments` sets `const realistic = useQuality() === "ultra"` and passes it
     to `highDetailUrl(g.url, realistic)`.
2. **`src/client/avatar/human/WornJewelry.tsx:269-273`**:
   - Computes `quality === "ultra" && useHighDetail`, so toggling
     `highDetail: true` on Balanced (`high`) or Performance (`low`) does not
     load the `-hi` jewelry files.
3. **`src/client/rooms/shared/useStaticAssetDetail.ts:14` and direct
   `staticAssetDetail(quality, ...)` callers**:
   - `useStaticAssetDetail.ts:14` reads `useQuality()` and passes it straight
     to `staticAssetDetail(quality, distanceSquared)`.
   - Four direct callers bypass `useDetail()` the same way:
     - `src/client/city/events/CityFinds.tsx:91,124`
     - `src/client/rooms/farm/MatureCrop.tsx:117,125`
     - `src/client/rooms/Farm.tsx:116,126`
     - `src/client/rooms/Zoo.tsx:345,352`
4. **Inline `useQuality()` detail switches**:
   - `src/client/rooms/shared/CityHobbyProp.tsx:26,37-40` branches on
     `quality === "ultra"`, `quality === "high"`, and `quality === "low"`
     instead of `useDetail()`.
   - `src/client/rooms/apartmentbuild/GrowStation.tsx:28,34,54` checks
     `quality !== "low"` directly instead of `useDetail() !== "low"`.

## Follow-up split plan

1. **Slice 1 (this doc)**: Document the `original-assets` workflow, snapshot
   the 46 `public/models/` families, and list the 4 code-level gaps.
2. **Slice 2 (code wiring)**: Wire `useStaticAssetDetail.ts`, its 4 direct
   callers, `CityHobbyProp.tsx`, `GrowStation.tsx`, and (pending the owner
   decision below) `HumanDoll.tsx` and `WornJewelry.tsx` to `useDetail()` with
   unit tests covering `highDetail` toggling on each preset.
3. **Slice 3 (archive reconciliation)**: Compare the 1,199 single-res GLBs and
   the 15 `far`-only / 4 `near`-only `crowd` assets against
   `origin/original-assets` and `local-assets/` to separate already-full props
   from genuinely downsampled imports.
4. **Slice 4+ (per-family re-imports)**: Re-import and archive missing
   high-detail sources one family per PR (keeping vehicles in `#1386` and hair
   in `#1369`/`#1379`/`#1384`).

## Open question for owner

Should `highDetail: true` enable the `-hi` doll and jewelry GLBs on Balanced
(`high`) as well as Realistic (`ultra`) — or should `-hi` doll/jewelry stay
`ultra`-only to limit memory and draw cost on Balanced?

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
