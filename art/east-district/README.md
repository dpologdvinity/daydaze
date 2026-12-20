# East District streets models

Models that dress the city's streets, from the Little Manila food street to
the Chinatown and Koreatown night market. Each shipped file is a byte-for-byte
copy of the optimized GLB from the [archived creative variants][variants],
chosen over its `variants/placement/` source because the creative variant is
the one with the finished finish and fittings. Copy the archived file to the
path below under the same name to restore it, and check it with `sha256sum`.
The archive's [creative manifest][sources] records both the source and the
shipped checksum. `src/game/city/meshyDecor.ts` places them.

| Shipped file (under `public/models/meshy/`)                                | Name            | Archived variant (`variants/creative/`)                      | sha256                                                             |
| -------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------ | ------------------------------------------------------------------ |
| `little-manila-market-street/little-manila-tagpi-market-canopy.glb`        | Capiz at Dawn   | `heritage/little-manila-tagpi-market-canopy.glb`             | `d73d261e745bd9b4c8f4b2112c7b3262ab9215b8464aa88b49c07e808f352951` |
| `little-manila-market-street/little-manila-sari-sari-corner-awning.glb`    | Mango Street Awning | `heritage/little-manila-sari-sari-corner-awning.glb`     | `6058f631f80aa3ac71d1d322e73df7c9207db9eefaee342ef13bc0502b528a00` |

Sizes in meters as the files stand (the city fits them with a uniform scale):

| Model   | Width | Height | Depth | Triangles | Draws | Where it hangs                                                                              |
| ------- | ----- | ------ | ----- | --------- | ----- | ------------------------------------------------------------------------------------------- |
| Canopy  | 3.0   | 1.22   | 0.54  | 8,170     | 2     | On the Carinderia Lola Ising's front, foot on the cornice line above its sign board (4.15 m), at native size |
| Awning  | 3.4   | 1.31   | 1.67  | 7,822     | 2     | On the Point and Eat Kitchen's front over its south window, wall edge at the sign board's foot, fitted to 3 m wide |

`qa_glb.mjs` fails the canopy on its 8,000-triangle prop limit (the awning
passes). Each is drawn once, only within 60 m of the player on the low tier
(140 m on the others), so the limit is a prop heuristic, not a budget breach.

[variants]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative
[sources]: https://github.com/dpologdvinity/daydaze-archive/blob/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/creative-review/creative-manifest.json
