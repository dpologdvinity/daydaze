# Nightlife B models (The Skylark, Jazz Club, Back Room)

The four decorations are Meshy-generated creative variants, byte-for-byte
copies of the optimized GLBs from the [archived creative variants][variants]
(`variants/creative/nightlife/`, no Meshy credits spent). Each is committed
under `public/models/meshy/<venue>/`; the manifest in the archive records the
original sources and checksums ([creative manifest][sources]). They are not
rebuilt by `art/meshy/optimize.sh`: to restore one, copy it from the pinned
archive commit (or a local `local-assets/meshy/2026-12-15/` checkout).

| Shipped file | Archived variant | Placed |
| ------------ | ---------------- | ------ |
| `the-skylark/skylark-feather-bar.glb` | Pink Heron Bar | D-shaped bar front east of the wooden bar (`FEATHER_BAR` in `src/game/venues/nightlife/rooftop.ts`) |
| `the-skylark/skylark-star-pergola.glb` | Astral Veranda | Canopy over the terrace picnic table (`PERGOLA`) |
| `jazz-club/jazz-club-brass-wall-sculpture.glb` | Blue Note Brass | Rear stage backdrop (`src/game/venues/nightlife/jazzClub.ts`) |
| `back-room/back-room-sunburst-fireplace.glb` | Cinder Rose | Lounge wall (`src/game/venues/nightlife/backRoom.ts`) |

The creative (not placement) variant is shipped for all four: the issues name
it, and it carries the graded finish. Each is over the default 8,000 triangle
limit of `art/lib/blender/qa_glb.mjs` (8.3k to 10.1k; run it with
`--max-tris 12000 --no-ground`, the wall pieces are not meant to stand on
the floor), but they are single props, two draws each.

To prove a checkout holds the archived files, run `sha256sum` in
`public/models/meshy/` and compare:

```text
a5d47f688bbf6cbffc3f79323c653b68d5b9e05cece57afdf7e9671e1becd187  the-skylark/skylark-feather-bar.glb
45717afe74f93443a3febe87e0f459491c995fed4cc9c81b35341c1f73c3ad43  the-skylark/skylark-star-pergola.glb
632c288d5788b889eb80e6484890593aa2d5a44e36159df69237aff76b26adb3  jazz-club/jazz-club-brass-wall-sculpture.glb
b75cdb314128cd719ca0d3fa9e6895afe1ed6a095c7b7ea4bee1e6bb1269707e  back-room/back-room-sunburst-fireplace.glb
```

[variants]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative/nightlife
[sources]: https://github.com/dpologdvinity/daydaze-archive/blob/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/creative-review/creative-manifest.json
