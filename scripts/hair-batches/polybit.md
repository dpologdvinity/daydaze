# Polybit hair sources

Both Sketchfab packages are CC-BY 4.0; their bundled licenses credit Digital
3D Vision. The issue records the account's rename to `_polybit_`. Retain the
bundled license files with the originals.

| Style                                                                                                 | Package under `HAIR_DOWNLOADS`                  | Hair triangles |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------------- | -------------: |
| [Long Wavy Hair](https://sketchfab.com/3d-models/long-wavy-hair-e4be2ec60e3146e79bbf50082b93d440)     | `hair-sketchfab-polybit-long-wavy-hair-e4be2`   |         81,727 |
| [Elegant Ponytail](https://sketchfab.com/3d-models/elegant-ponytail-b2d820ee1c1640f683c27b376ca21955) | `hair-sketchfab-polybit-elegant-ponytail-b2d82` |        308,236 |

Each has 4096 × 4096 base-color RGBA, metallic-roughness and normal PNGs;
the textured hair material uses alpha blend. The source mannequin has 29
mesh pieces and is used for fitting, then dropped. Triangle counts are source
glTF indices, before fitting or added caps. The ponytail also has a separate
untextured material, which must retain its appearance and recolor correctly.

Build and inspect both bodies and compare with front, three-quarter and back
source views. Verify alpha and all source maps after export, the mannequin's
removal, the ponytail's swing and the fit around the eyes and shoulders. Make
low-detail twins and tiles, register the styles, and add shipped assets to both
credits registries before a PR.

The archived files match `hair/SHA256SUMS` on `original-assets`. Run the
manual `hair-bake.yml` workflow with `polybit-waves,polybit-pony`, both package
names above, and `body=both`. The bake is a fit trial, not a verified release:
compare the resulting near meshes with the source triangle counts and image
bytes, check authored normals and materials, and inspect both near and distant
models on both bodies before registering or shipping them. The distant twins are
independently simplified; evaluate silhouette and scalp coverage in game.
