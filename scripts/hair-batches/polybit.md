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
names above, and `body=both`. The archived originals retain every PNG byte.

Release bake 53283698056 retained all authored triangles and normals for
each body. The near models use their source hairlines directly, and preserve
each original alpha-blended mesh's draw group for transparent-layer sorting. The 680
root-cap triangles are added only to distant variants. The source maps total
30.56 MiB, exceeding the 25 MiB per-file hosting limit even before geometry.
Near models retain
all three maps at 4096 × 4096. Base color uses quality-97 WebP with exact
alpha and mean visible RGB difference of 1.966/255. Normal and metallic-
roughness use lossless WebP. The 1024-pixel texture variants use identical
geometry to their full-size counterparts.

| Style                | Near triangles | Distant triangles (F/M) | Near size (F/M, MiB) |
| -------------------- | -------------: | ----------------------: | -------------------: |
| Waist-length waves   |         81,727 |           2,780 / 2,780 |        19.20 / 19.30 |
| Elegant low ponytail |        308,236 |           2,780 / 2,780 |        22.43 / 22.64 |

The distant versions are simplified independently, with a 680-triangle root
cap added for coverage. The ponytail's separate black bow keeps its source
material and can be dyed independently. The chooser tiles were generated in
run 53283698056.
