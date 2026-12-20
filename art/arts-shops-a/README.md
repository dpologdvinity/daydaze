# Arts and shops A: Meshy decor

Starlight Galleria, Vinyl Vault, Espresso Lab and Sucre Patisserie each carry
one to two Meshy models. Every file is a byte-for-byte copy of the optimized
GLB in the [archived creative variants][variants] (`variants/creative/arts/`).
To restore one, copy the archived file to the path below and check it with
`sha256sum`. The archive's [creative manifest][manifest] records each file's
source and checksum. The shipped copies need no rebuild step: nothing here is
converted or re-optimized.

The runway arch is 10,000 triangles (`qa_glb.mjs --max-tris 10000`); its
placement and geometry variants are the same mesh, so there is no lighter
choice. The room code fits each model to a size in meters, so the numbers
below are the shipped (pre-fit) ones.

## Starlight Galleria (#912)

| Shipped file (under `public/models/meshy/`)                   | Name             | Triangles | sha256                                                             |
| ------------------------------------------------------------- | ---------------- | --------- | ------------------------------------------------------------------ |
| `starlight-galleria/galleria-celestial-runway-backdrop.glb`   | Black Orchid Show | 10,000    | `b955c3608efdd175e7cb121ec341c6d314df951c4cf76f173ddde22024186298` |
| `starlight-galleria/galleria-halo-pedestal.glb`               | Pearl Sample Stand | 5,492    | `075a725d7a73a3bd38be2a1f424be96ee95610096e633d0535a99cb1c29b1d7c` |

## Vinyl Vault (#914)

| Shipped file (under `public/models/meshy/`)       | Name         | Triangles | sha256                                                             |
| ------------------------------------------------- | ------------ | --------- | ------------------------------------------------------------------ |
| `vinyl-vault/vinyl-vault-sound-crown.glb`         | Pressed Plum | 7,000     | `4d03b9d2c81a0fa748b0df7d3fb4225efc2e7f3c4a81ea1991e86ee8ece99d0c` |

[variants]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative/arts
[manifest]: https://github.com/dpologdvinity/daydaze-archive/blob/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/creative-review/creative-manifest.json
