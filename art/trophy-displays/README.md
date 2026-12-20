# Trophy display models

The six trophies on display in Karaoke, the Speedway, the Boardwalk Arcade,
Surf Shack, the Skatepark and the Catwalk are byte-for-byte copies of the
optimized GLBs from the [archived creative variants][variants]. Copy the
archived file to the folder below under the same name to restore it, and check
it with `sha256sum`. Each trophy is the `creative` variant of its
`variants/placement/trophies/` source; the archive's creative manifest records
both checksums. [Creative variant sources][sources]

| Shipped file (under `public/models/meshy/`)                | Name               | sha256                                                             |
| ---------------------------------------------------------- | ------------------ | ------------------------------------------------------------------ |
| `karaoke/karaoke-moonnote.glb`                             | Sapphire Encore    | `430ad03d63037726caf62c34761b4af7998bb8cc40894be2a512e5eb0d62342e` |
| `the-speedway/starlight-race-comet-cup.glb`                | Turbine Trophy     | `3f9dd333a6589d0d873575adfc89264bac31850a80a06ceda11f9cdb7ef00b47` |
| `boardwalk-arcade/boardwalk-arcade-star-roll.glb`          | Blacklight Roll    | `64e18a0d2b89499e4fc58ad5419fb1a344870ed320578cfe89828a9722056dc5` |
| `surf-shack/surf-shack-pearl-crest.glb`                    | Sunset Barrel      | `d129b0d3d9d98016a1763f8545bce7b892013f36c8d06b8120d3b61b5e0ca164` |
| `skatepark/daydaze-skatepark-moonshot.glb`                 | Tangerine Halfpipe | `63fcacddf021e93faf2208947770d8180d611ec589138c7d4661d2cc8c899c2a` |
| `the-catwalk/daydaze-catwalk-golden-step.glb`              | Obsidian Runway    | `d43a5e707f140fd379606132403b07c73c14848f5322b5d5bec4067ff9cc9f28` |

Each is about 28 cm tall and 4,300 to 4,700 triangles in two draws, so the
rooms fit them up to three times larger (see the display in each room file).

[variants]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative/trophies
[sources]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/creative-review
