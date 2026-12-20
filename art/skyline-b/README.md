# Skyline B models (Vesper Hotel, City Trust, Skydeck)

Facade and rooftop accents for three downtown towers (issues #924, #925 and #927).
Each shipped file is a byte-for-byte copy of the optimized GLB from the
[archived creative variants][variants], chosen over its `variants/placement/`
source because the creative variant is the one with the finished finish and
fittings. Copy the archived file to the path below under the same name to
restore it, and check it with `sha256sum`. The archive's [creative
manifest][sources] records both the source and the shipped checksum.
`src/game/city/meshyDecor.ts` places them; `src/client/city/MeshyDecor.tsx`
draws each one only near the player.

| Shipped file (under `public/models/meshy/`) | Name               | Archived variant (`variants/creative/`)     | sha256                                                             |
| ------------------------------------------- | ------------------ | ------------------------------------------- | ------------------------------------------------------------------ |
| `vesper-hotel/copper-leaf-canopy.glb`       | Lilyglass Marquise | `skyline/copper-leaf-canopy.glb`            | `3613b51505bd17a8520c00ac78fa8f96367d0b0302a4a24bee1fb1a1a610e881` |
| `vesper-hotel/catalpa-roof-planter.glb`     | Autumn Catalpa     | `skyline/catalpa-roof-planter.glb`          | `aadaa49855bfbb71b92172abe696c5f8169c91f4f288d20f3cee7f445b668ff1` |
| `city-trust/starwell-grille.glb`            | Rose Compass       | `skyline/starwell-grille.glb`               | `b94ced0a0618b2b76bd2abda0c14530764e2185356de3c48d4caae8859357369` |
| `skydeck/meteor-roof-pavilion.glb`          | Prism Rain         | `skyline/meteor-roof-pavilion.glb`          | `29eda247e46b06fd765fa036775b147fcefbb4459db706728a6a45137e0c645d` |
| `skydeck/celestial-roof-stone-blockout.glb` | Folded Obsidian    | `skyline/celestial-roof-stone-blockout.glb` | `cd1296689dc697872f97f6c4429229c71f8d4a371fb6a8780ffa954cceefc186` |

Sizes in meters as the files stand (the city fits each with one uniform scale):

| Model    | Width | Height | Depth | Triangles | Draws | Where it stands                                                                                      |
| -------- | ----- | ------ | ----- | --------- | ----- | ---------------------------------------------------------------------------------------------------- |
| Canopy   | 5.0   | 1.59   | 1.84  | 8,186     | 2     | On the Vesper Hotel's street face over its glass ground floor, glass drops 2.8 m up, at 1.1 times    |
| Planter  | 2.44  | 3.0    | 1.31  | 6,612     | 2     | Two on the Vesper Hotel's roof, at the front corners between the parapet and the crown, at 1.5 times |
| Grille   | 2.0   | 1.11   | 0.17  | 5,180     | 2     | On City Trust's street face over its door, above the 5.5 m ground floor, at 4 times (8 m across)     |
| Pavilion | 5.0   | 4.39   | 4.99  | 9,080     | 2     | On top of the Skydeck's mechanical crown (33.4 m), toward its front edge, at 1.3 times               |
| Bloom    | 1.69  | 3.0    | 0.57  | 2,237     | 2     | On the Skydeck's crown beside the pavilion, at 1.4 times                                             |

`qa_glb.mjs` fails the canopy and the pavilion on its 8,000-triangle prop
limit by a few percent (the rest pass), and also reports the canopy as not
grounded because its glass drops hang below the model's origin; the city
grounds every model by its lowest point. Each piece is drawn once, only within
140 m of the player on the low tier (320 m on the others, 80 and 160 m for the
two facade pieces), so the limit is a prop heuristic, not a budget breach.
Nothing here is solid: the canopy and grille hang over a walker's head and the
rest stand on roofs, so there are no blockers.

[variants]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative
[sources]: https://github.com/dpologdvinity/daydaze-archive/blob/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/creative-review/creative-manifest.json
