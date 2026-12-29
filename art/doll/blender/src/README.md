# art/doll/blender/src/

Source files for the doll's wearable parts.

| File | What it is |
| --- | --- |
| `braid-strips.png`, `braid-strips.json` | The braid, twist and curl strips `../braid_strip.py` renders from Blender's own hair node groups, shared by every style in `../hair_built.py`. |

`footwear.json` selects the downloadable MakeHuman shoe, sock and hat proxies,
with separate masculine source meshes and simplification ratios where needed.
`footwear-community.json` pins individual files from the MakeHuman asset index.
`../fetch_makehuman.sh` downloads the source files and checks their hashes.
`uv run --script art/doll/blender/pack_fishnet.py` rebuilds the tights mask.

`garments.json` lists the downloaded tops, bottoms, dresses and outerwear (`../garments.py`
explains each field), and `garments-community.json` pins their MakeHuman
community files with checksums. To add one, find its node id in the asset
index and run `python3 art/doll/blender/pin_community.py
art/doll/blender/src/garments-community.json <folder>=<nid>`, which also
prints the license. Some community files keep MakeClothes' default
"AGPL3, author Unknown" header although the uploader chose CC0 or CC-BY on
the site; the site's license is the one credited (`docs/assets.md`).
`meshy/` holds the textures Meshy's retexture painted onto free garments'
own UVs for the pieces no free download has (barong, Filipiniana top,
football jersey, track, bomber and varsity jackets).

### Importing from a MakeHuman asset-pack `.zip`

`../import_zip_pack.py` extracts a downloaded MakeHuman clothes pack (only
`.mhclo`, `.obj`, `.mhmat`, and the diffuse texture) into
`../.cache/mhassets/clothes/`, optionally registers entries in
`garments.json`, `src/game/avatar/wardrobe.ts`, `src/game/avatar/closet.ts`,
`docs/assets.md`, and `src/game/core/credits.ts`, and can trigger the Blender
build, GLB optimization, and closet thumbnail render:

```bash
# Preview entries without extracting
python3 art/doll/blender/import_zip_pack.py local-assets/makehuman/underwear01_cc0.zip

# Extract, register, build both rigs, optimize GLBs, and render thumbnails
python3 art/doll/blender/import_zip_pack.py local-assets/makehuman/underwear01_cc0.zip \
  --apply --register --build

# Filter to specific folders
python3 art/doll/blender/import_zip_pack.py local-assets/makehuman/dress01_cc0.zip \
  --apply --register --only='mini|wrap'
```

After running, verify each guessed `slot` (`Top`, `Bottom`, `Dress`, `Outer`)
and closet style tag, then run
`node --experimental-strip-types --test src/game/core/credits.test.ts`.

## Notes

- Part of the [doll pipeline](../../README.md).
