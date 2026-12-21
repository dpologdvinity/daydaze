# Nightlife A models (Club Pulse, Orbit, The Violet Hour, La Noche)

These decorations are byte-for-byte copies of the optimized GLBs from the
[archived creative variants][variants] (nightlife group, pinned archive commit
`1da0adec8adb5aa5bacb4fdd17b047a0c62d237b`). Each shipped file keeps its archive
name. To restore one, copy `variants/creative/nightlife/<name>.glb` from the
archive into the folder below and check it against the sha256 here
(`sha256sum <file>`). The archive also holds the variant generator, the design
parameters and a manifest with input and output checksums
([creative variant sources][sources]).

| Venue        | Shipped file (`public/models/meshy/<folder>/`)               | Archive title  | sha256                                                             |
| ------------ | ------------------------------------------------------------ | -------------- | ------------------------------------------------------------------ |
| Club Pulse   | `club-pulse/pulse-ribbon-dj-booth.glb`                       | Ion Ribbon     | `b8172eb87edf144f2c2e571e116a2eedbcbcd4c091f26afecd87b8ff60a9ed2b` |
| Club Pulse   | `club-pulse/pulse-faceted-portal.glb`                        | Citrus Voltage | `fa28cb62b1adaf818135ecbe070e8b3dde9c165f2e681cb2b62a205b64f3ec54` |
| Club Pulse   | `club-pulse/pulse-suspended-light-crown.glb`                 | Cherry Circuit | `312b4f2e97d0d58afd3053df3c11187bcfce2d7ad9dbaa8a079fdb3de419828e` |
| Orbit        | `orbit/orbit-saturn-lounge-island.glb`                       | Amethyst Ring  | `9c285cb89d6b84ac3fa2e0fbd3d110ce111ded53e2eb0525a812b9da82ba9eea` |
| Orbit        | `orbit/orbit-orrery-pendant.glb`                             | Copper Europa  | `323111b05d67a0fb54278240cc0b70a335f7af3875ff9a4099cd9586d2c904bc` |
| Violet Hour  | `violet-hour/violet-hour-vitrine.glb`                        | Dark Iris      | `fd2a0b7b092647e92841c09331048969b84bc7d78b6cb376c476acd11b3045cf` |
| La Noche     | `la-noche/la-noche-marigold-proscenium.glb`                  | Jade Marigold  | `28c63d2a3766aba3813d18b265da328fac916777d27d1ed6298945c5fdbd733c` |

## Variants compared

Each id also has a `variants/placement/nightlife/` file (the same shape scaled to
its target meters: 3 m booth, 4 m portal and island, 6 m proscenium, 2.4 m
vitrine) and the portal has a `variants/night-material/` file (blue base with a
magenta light channel, 1 draw). The shipped creative variants are those
placement shapes restyled by the archive's generator (the crown also gains
jewel drops), so floor footprints, pivots and the portal's measured opening
(1.28 m clear at the floor, in `review/opening-checks.json`) match. No geometry
variant exists for these ids. The creative files were chosen because the issues
name them, they add emissive accents the room's night lighting needs, and the
portal's green and amber sit with Pulse's cyan and pink. The placement and
night-material files were compared from the manifests and review sheets, not
rendered in the game.

[variants]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative/nightlife
[sources]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/creative-review
