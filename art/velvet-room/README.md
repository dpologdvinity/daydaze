# Velvet Room models

The Velvet Room decorations are byte-for-byte copies of the optimized GLBs
from the [archived creative variants][variants]. Copy the archived files to
`public/models/meshy/velvet-room/` under the names below to restore them.

- Copy `velvet-crescent-banquette.glb` to `black-cherry-salon.glb`.
- Copy `velvet-moon-stage-crown.glb` to `champagne-eclipse.glb`.
- Copy `velvet-scalloped-bar.glb` to `smoke-and-amber.glb`.

Measured native sizes (width x height x depth, meters) live in
`src/game/venues/nightlife/velvetRoom.ts`. The banquette is 3.2 x 1.08 x 2.08, its back toward
-z and open toward +z. The crown is 5.0 x 4.77 x 0.39; the room hangs it flat, face up, over the dance floor. The bar is 4.0 x 1.30 x
1.36 with its scalloped front toward +z.

Each file is the creative variant built from a source variant. The bar and
banquette come from `variants/placement/`, the crown from `variants/geometry/`,
the repaired version with the wider passage between its crescents:

Check a checkout with `sha256sum public/models/meshy/velvet-room/*.glb`.

- `black-cherry-salon.glb`: archived `velvet-crescent-banquette.glb` (built from `variants/placement/nightlife/`)
  SHA-256 `218576cc5d2a6ad0169b432d97856ec5501da1ed1ef48e5ae228038894b54c70`
- `champagne-eclipse.glb`: archived `velvet-moon-stage-crown.glb` (built from `variants/geometry/nightlife/`)
  SHA-256 `c6eb50d87875478754b646394801b7ddbe09e914281f764b066cfdfcf373a3ea`
- `smoke-and-amber.glb`: archived `velvet-scalloped-bar.glb` (built from `variants/placement/nightlife/`)
  SHA-256 `fadfb1343d6181547fd33d07e408f37503584554978f1cfde6df1f45790c3919`

The archive also holds the variant generator, design parameters, and a manifest
with the input and output checksums. [Creative variant sources][sources]

[variants]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative/nightlife
[sources]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/creative-review
