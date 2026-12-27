# Waterfront venue models

Four models decorate Beachside's boardwalk and Lagoon Links. Each shipped file
is a byte-for-byte copy of the optimized GLB from the [archived creative
variants][variants]. Beachside's two pieces and the pearl shell come from
`variants/creative/shore/` and the shell cup from `variants/creative/trophies/`.
The pearl shell's source is `variants/geometry/shore/` (the repaired golf
passage), the other three's is `variants/placement/`. Copy the archived file to
the path below under the same name to restore it, and check it with
`sha256sum`. The archive's [creative manifest][sources] records both the source
and the shipped checksum.

| Shipped file (under `public/models/meshy/`)         | Name              | Archived variant (`variants/creative/`)    | sha256                                                             |
| --------------------------------------------------- | ----------------- | ------------------------------------------ | ------------------------------------------------------------------ |
| `beachside/beachside-conch-shower.glb`              | Seafoam Rinse     | `shore/beachside-conch-shower.glb`         | `7600dcc55c64c300deeb8abdbe100cbf610edfe339105dc219c5e85ac4f05368` |
| `beachside/beachside-shell-seat.glb`                | Peach Strand      | `shore/beachside-shell-seat.glb`           | `476b5b6ece89c781acff8314571f0436bad9930eb5d248c7d5b2992bf4c2fc1d` |
| `lagoon-links/lagoon-links-pearl-obstacle.glb`      | Black Pearl Putt  | `shore/lagoon-links-pearl-obstacle.glb`    | `1e54fc8f9f2571b4fa0fbc2595881bb298ca8784549db59f851d5d6e4064d627` |
| `lagoon-links/lagoon-links-shell-cup.glb`           | Copper Open       | `trophies/lagoon-links-shell-cup.glb`      | `e5a43bb0f974df91064ff68230b4c9fa9e48419ee735c80817875f0496b29beb` |

Sizes in meters, as the files stand (`qa_glb.mjs` passes all four):

| Model        | Width | Height | Depth | Triangles | Draws | Where it stands                                                                                  |
| ------------ | ----- | ------ | ----- | --------- | ----- | ------------------------------------------------------------------------------------------------ |
| Conch shower | 0.86  | 2.50   | 0.84  | 7,158     | 2     | On the deck inside the west edge of a beach access, at native size, drawn within 48 m |
| Shell seat   | 2.50  | 1.30   | 0.57  | 7,258     | 2     | On the deck 3 m west of a bench, at native size, drawn within 48 m                    |
| Pearl shell  | 1.30  | 1.36   | 1.02  | 7,648     | 2     | Lagoon Links' concourse, between the second tee and the scorecard, mouth to the concourse        |
| Shell cup    | 0.17  | 0.24   | 0.13  | 4,540     | 2     | On the scorecard post's card, fitted to 0.42 m tall                                              |

Beachside's pieces are drawn by `src/client/city/MeshyStreet.tsx` from the
spots in `src/game/city/beachsideDecor.ts`, which also holds their solid
footprints (the bases the walker meets). Lagoon Links' pearl shell takes its
fitted size and its solid footprint from `PEARL_SHELL` in
`src/game/venues/water/lagoonLinks.ts`; the cup stands over the scorecard post's footprint.

[variants]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative
[sources]: https://github.com/dpologdvinity/daydaze-archive/blob/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/creative-review/creative-manifest.json
