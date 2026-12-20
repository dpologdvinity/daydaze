# Skyline A models (Arcade Square, Glass Tower, Museum, Exchange Block)

Rooftop and facade accents for four downtown and Little Manila buildings
(issues #920 to #923). Each shipped file is a byte-for-byte copy of the
optimized GLB from the [archived creative variants][variants], chosen over its
`variants/placement/` source because the creative variant is the one with the
finished finish and fittings. Copy the archived file to the path below under
the same name to restore it, and check it with `sha256sum`. The archive's
[creative manifest][sources] records both the source and the shipped checksum.
`src/game/city/meshyDecor.ts` places them; `src/client/city/MeshyDecor.tsx`
draws each one only near the player.

| Shipped file (under `public/models/meshy/`) | Name              | Archived variant (`variants/creative/`) | sha256                                                             |
| ------------------------------------------- | ----------------- | --------------------------------------- | ------------------------------------------------------------------ |
| `arcade-square/botanical-finial.glb`        | Moonmint Ginkgo   | `skyline/botanical-finial.glb`          | `5d5804bc4261f5a998f0fd97b80fc220d98afb646fe9cad6a278b5d9e591b2ac` |
| `arcade-square/celestial-bay.glb`           | Cassiopeia Bay    | `skyline/celestial-bay.glb`             | `77e9f22c450ab0d31c0db244d3552f20a6ea5b96fc60f57abb70bece3f93b25c` |
| `glass-tower/orrery-crown.glb`              | Eclipse Engine    | `skyline/orrery-crown.glb`              | `616224184c8049d47fd6e571cd2198bc5404b0fcfe468381c734098263dbbd36` |
| `glass-tower/comet-spire.glb`               | Redshift Beacon   | `skyline/comet-spire.glb`               | `39a8e49bfd65ab567f421216e88aee60c8fd0a0ea96555d62f9982bb98a7f5bc` |
| `museum/moon-glass-cupola.glb`              | Aurora Dome       | `skyline/moon-glass-cupola.glb`         | `c6d4d82581b68d2ef7879b3c99c3b66ce71f1c00ecf24f15bfd1da06e2495a59` |
| `museum/terrace-sundial.glb`                | The Longest Day   | `skyline/terrace-sundial.glb`           | `1cbdf55146e85ffb45fd41c37c24b196cbdfb0dcf7f47a5c35086ae32be499d7` |
| `exchange-block/twilight-ziggurat.glb`      | Dusk Exchange     | `skyline/twilight-ziggurat.glb`         | `db2d06918a540ea7b06bb74197e968c5cab3e4fe0e7ba20fbbdea8c7dfa31a83` |
| `exchange-block/golden-hour-cornice.glb`    | Blue-Hour Frieze  | `skyline/golden-hour-cornice.glb`       | `e0172e88d3de23e4ee6df7e9b7884a470bc7b464bb95705db8c8820625763d6a` |

Sizes in meters as the files stand (the city fits each with one uniform scale):

| Model       | Width | Height | Depth | Triangles | Draws | Where it stands                                                                                                  |
| ----------- | ----- | ------ | ----- | --------- | ----- | ---------------------------------------------------------------------------------------------------------------- |
| Finial      | 2.31  | 4.0    | 0.64  | 6,952     | 2     | Two on the Arcade Square's roof, at the front corners, at 1.5 times                                              |
| Bay         | 3.08  | 6.0    | 0.93  | 7,470     | 2     | On the Arcade Square's street face over the sign band (5.3 m up), at 1.15 times                                  |
| Orrery      | 6.71  | 7.12   | 4.44  | 10,882    | 2     | On top of the Glass Tower's mechanical crown (67.4 m), at 1.2 times; baked emissive                              |
| Spire       | 3.21  | 12.34  | 2.29  | 9,420     | 2     | On the Glass Tower's roof slab at its front corner, at native size                                               |
| Cupola      | 8.0   | 7.23   | 7.51  | 10,350    | 2     | On the Museo's roof, front half, at 0.9 times; baked emissive                                                    |
| Sundial     | 5.0   | 4.44   | 5.0   | 8,654     | 2     | In the passage between the Museo and the Halo-Halo building, at 0.6 times, on a solid round 3 m dais                   |
| Ziggurat    | 8.0   | 9.24   | 6.42  | 9,304     | 2     | On the Exchange Block's roof, front left of center, at 0.8 times                                                 |
| Frieze      | 3.0   | 1.21   | 0.24  | 4,780     | 2     | On the Exchange Block's street face over the cafe sign (5.3 m up), at 3 times                                    |

`qa_glb.mjs` fails the orrery, spire, cupola, sundial and ziggurat on its
8,000-triangle prop limit (the finial, bay and frieze pass). Each is drawn
once, only within 140 m of the player on the low tier (320 m on the others,
80 and 160 m for the two facade pieces), so the limit is a prop heuristic, not
a budget breach. The sundial's dais is the model's round 5 m base (every vertex up to 0.89 m
lies within 2.5 m of its axis; the dial and blade stand inside it), so its
blocker is a 16-sided polygon of that radius and not the bounding box. The
passage it stands in has no walkable surface today; the blocker keeps a body
off the dais if one is ever laid.

[variants]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative
[sources]: https://github.com/dpologdvinity/daydaze-archive/blob/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/creative-review/creative-manifest.json
