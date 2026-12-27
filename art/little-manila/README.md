# Little Manila venue and plaza models

Seven models decorate Kamayan Hall, the Halo-Halo Haus storefront, the
Purple Pandesal Bakery and the Little Manila plaza (`docs/specs/2026-12-27-little-manila-plaza.md`). Each shipped file is a byte-for-byte copy of the
optimized GLB from the [archived creative variants][variants], chosen over its
`variants/placement/` source because the creative variant is the one with the
finished finish and fittings. Copy the archived file to the path below under
the same name to restore it, and check it with `sha256sum`. The archive's
[creative manifest][sources] records both the source and the shipped checksum.

| Shipped file (under `public/models/meshy/`)                    | Name              | Archived variant (`variants/creative/`)                  | sha256                                                             |
| -------------------------------------------------------------- | ----------------- | -------------------------------------------------------- | ------------------------------------------------------------------ |
| `kamayan-hall/kamayan-hall-bamboo-proscenium.glb`              | Evening Kamayan   | `heritage/kamayan-hall-bamboo-proscenium.glb`            | `48bb7e931e25dbf04a7dc90f672f3f8e80d94180233e8a5e3bc8e061a4f50016` |
| `kamayan-hall/kamayan-hall-feast-centerpiece.glb`              | Pandan Tablepiece | `heritage/kamayan-hall-feast-centerpiece.glb`            | `a58e2ad95b1587aa34cec6bf0345dc9e9c5c673faf5e7f9c0db397605858eec2` |
| `kamayan-hall/daydaze-cookoff-golden-leaf.glb`                 | Fireleaf Prize    | `trophies/daydaze-cookoff-golden-leaf.glb`               | `f3373cc1e6b47475593d1fd65bba98cb468c8fb105fb6b9bd46303dac4fec77d` |
| `halo-halo-haus/halo-halo-haus-sundae-pediment.glb`            | Calamansi Swirl   | `heritage/halo-halo-haus-sundae-pediment.glb`            | `2db203270524278e022f07172163638fb3622eb5f63e89d6376fece84272b7d4` |
| `purple-pandesal-bakery/purple-pandesal-ube-display.glb`       | Pandan & Pearl    | `heritage/purple-pandesal-ube-display.glb`               | `c9767ec9e5fc6183a1259df80844570c6f4de3f35665df49f4c585683a429c26` |
| `little-manila-plaza/little-manila-plaza-capiz-luminaire.glb`  | Capiz Luminaire   | `heritage/little-manila-plaza-capiz-luminaire.glb`       | `0d064e3c86c13c6780a6252dc1bf833284a10e6649a48304a05a532cb7645279` |
| `little-manila-plaza/little-manila-mango-leaf-bandstand.glb`   | Mango Bandstand   | `heritage/little-manila-mango-leaf-bandstand.glb`        | `abad696d53f40fcf26a0677c217fd44d9a0d8898e0dffe1292cc71e07ecc3339` |

Sizes in meters, as the files stand (the rooms fit them with the Prop helpers):

| Model            | Width | Height | Depth | Triangles | Draws | Where it stands                                                             |
| ---------------- | ----- | ------ | ----- | --------- | ----- | --------------------------------------------------------------------------- |
| Proscenium       | 4.0   | 4.0    | 0.56  | 9,488     | 1     | Across the boodle table's east head, fitted to 3.2 m tall                   |
| Centerpiece      | 0.70  | 0.77   | 0.50  | 8,684     | 2     | On the banana leaf between two sawsawan bowls                               |
| Cook-off trophy  | 0.14  | 0.28   | 0.11  | 4,630     | 2     | On a lit plinth east of the stoves, fitted to 0.55 m tall                   |
| Sundae pediment  | 3.0   | 2.9    | 0.63  | 7,130     | 2     | On the Halo-Halo Haus facade above the sign band, fitted to 2.4 by 2.3 m    |
| Ube display      | 0.80  | 0.76   | 0.50  | 7,440     | 2     | Against the glass of the bakery's front-left bay, fitted to 1.2 m wide      |
| Capiz luminaire  | 1.035 | 2.8    | 0.882 | 7,528     | 2     | Plaza gathering area (`[-209.5, 0, 20.5]`), native scale, baked emissive    |
| Mango bandstand  | 6.0   | 5.261  | 5.996 | 10,500    | 1     | Plaza performance nook (`[-204, 0, 29]`), native scale, 6 solid post discs  |

`qa_glb.mjs` fails the proscenium and the centerpiece on its 8,000-triangle
prop limit (the other three pass). Each is drawn once in a room that stays
well inside the 300,000-triangle low-tier budget, so the limit is a prop
heuristic, not a budget breach. Both plaza pieces pass `qa_glb.mjs` at its
16,000-triangle limit (capiz luminaire also passes 8,000; bandstand is 10,500
tris, 1 draw) and cull outside 60 m on the low tier (140 m on high).

[variants]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative
[sources]: https://github.com/dpologdvinity/daydaze-archive/blob/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/creative-review/creative-manifest.json
