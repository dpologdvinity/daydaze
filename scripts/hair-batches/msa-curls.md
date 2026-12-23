# MotionStudioArts curls: source and build notes

All four original Sketchfab packages are CC-BY-4.0 by MotionStudioArts. Archive
complete packages, including metadata, scene files, textures and license files.
Triangle counts below are indexed source scene totals, before any fitting or
exact duplicate removal; the exported geometry must be measured independently.

| Style | Source | Source triangles |
| --- | --- | ---: |
| curl-shag | [Free Curly Hairs 01](https://sketchfab.com/3d-models/free-curly-hairs-01-b075e229ad2a45dbbaf0c4e80fa692a1) | 85,266 |
| spiral-curls | [Small Brown Curly Hairs 05](https://sketchfab.com/3d-models/small-brown-curly-hairs-05-5d92e7bd3b4f4b08ac7f27a057e0bae0) | 77,242 |
| curl-halo | [Black Short Curl Hairs 06](https://sketchfab.com/3d-models/black-short-curl-hairs-06-0f77a56bc72a404abba7914af3ab6c0e) | 97,242 |
| frizz-curls | [Curly Hairs Brown 04](https://sketchfab.com/3d-models/curly-hairs-brown-04-3b34362ea9034086b0594772daa464f0) | 171,242 |

Each source has two double-sided blended materials, GoZMesh and Sclup. Both
have diffuse and specular-glossiness textures; GoZMesh has a normal map in all
four. Curl-shag also has a Sclup normal and occlusion maps on both materials.
The remaining three have no source occlusion or Sclup normal. Frizz-curls has a
non-white Sclup diffuse factor. Preserve original factors, alpha, all maps,
geometry and dye support, and compare the exported assets with the originals.
The build opts into the shared original-material copy path, but Blender's
specular-glossiness import/export fidelity is **not yet verified**. Inspect the
output material channels and factors against each original before shipping; a
copied Blender material alone does not establish that every channel survived.

Once a Blender slot is assigned, run from this worktree with the original
packages in the main checkout and durable output in the shared cache:

```bash
HAIR_DOWNLOADS="$HOME/git/daydaze/local-assets/downloads/hair" \
DOLL_OUT="$PWD/.cache/msa-curls" bash scripts/hair-batches/msa-curls.sh
```

The script rejects `HAIR_FULL` so an inherited near-triangle limit cannot
silently reduce the builds. Then create distant variants and tiles, register
styles and credits, and compare source and both fitted bodies from front,
three-quarter and back, including low-tier alpha sorting. Do not publish until
material fidelity, fitting and geometry counts have been verified.
