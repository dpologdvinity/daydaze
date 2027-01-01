# Real street trees

The city's street trees (`public/models/nature/real-tree-1..8.glb`, drawn by
`src/client/city/CityTrees.tsx`) are realistic Sketchfab trees, all CC-BY 4.0.
Credits are in `docs/assets.md` and `src/game/core/credits.ts`. Downloads live in the
git-ignored `art/nature/.cache/<name>/` and are only ever read as data.

| File          | Tree                       | Author        | Height | Tris hi | Tris lo |
| ------------- | -------------------------- | ------------- | ------ | ------- | ------- |
| real-tree-1   | Linden                     | Georgeous     | 11 m   | 30010   | 738     |
| real-tree-2   | Petiolate oak              | Georgeous     | 10 m   | 27352   | 468     |
| real-tree-3   | Elm                        | Georgeous     | 12 m   | 32203   | 573     |
| real-tree-4   | European beech             | Mega Tree     | 9 m    | 21048   | 443     |
| real-tree-5   | Poplar (tall, narrow)      | Georgeous     | 12 m   | 31288   | 564     |
| real-tree-6   | Maple (garden tree)        | evolveduk     | 8 m    | 20921   | 800     |
| real-tree-7   | Ginkgo (garden tree)       | PuzzledPapaya | 9 m    | 24756   | 684     |
| real-tree-8   | Beech (garden tree)        | evolveduk     | 7.5 m  | 6017    | 458     |

Sources (Sketchfab model pages, uid is the last path segment):

1. <https://sketchfab.com/3d-models/linden-tree-c0c3aa73cc9945d2a36c01a0d8d6d4bb>
2. <https://sketchfab.com/3d-models/petiolate-oak-tree-748ebed1c5f244bb8f470c4ad5557431>
3. <https://sketchfab.com/3d-models/elm-tree-859d8f4480dd4b8a8815615d2e4576de>
4. <https://sketchfab.com/3d-models/realistic-tree-models-for-games-b27168d5dbee4abe878d46aa045d1ddc>
5. <https://sketchfab.com/3d-models/poplar-tree-a5b96e45d2a3477ea46be04573abd72e>
6. <https://sketchfab.com/3d-models/maple-tree-b5e945e7abcc471da6547c04e314774c>
7. <https://sketchfab.com/3d-models/ginkgo-tree-springsummer-2aa9348064c243f8b1f67ba73707c45e>
8. <https://sketchfab.com/3d-models/beech-tree-0983d8933531491f9be71c669e8a907b>

Searched and rejected: Stuffin3D CC0 trees (stylized, one opaque mesh), the
photoscanned sycamores (trunk only), the honey locust scan (sheet leaves and a
ground patch), PlantCatalog red oaks (bare saplings), Poly Haven trees (millions
of triangles). Palms are handled elsewhere.

## Commands

Download (needs `SKETCHFAB_API_TOKEN`; run through `bash scripts/with-env.sh`):

```sh
curl -s -H "Authorization: Token $SKETCHFAB_API_TOKEN" \
  https://api.sketchfab.com/v3/models/<uid>/download   # glb.url, then curl -L
```

Per tree, with `<name>` the cache directory:

```sh
# 1. scale, ground, matte alpha-cut leaves, crown-shaped leaf normals
node art/nature/normalize_tree.mjs .cache/<name>/in.glb .cache/<name>/norm.glb <height_m> <ground_frac>
# 2. near twin (the linden also took --simplify true --simplify-ratio 0.65 --simplify-error 0.01)
npx -y @gltf-transform/cli@4.5.1 optimize norm.glb real-tree-N.glb --compress meshopt \
  --texture-compress webp --texture-size 1024 --simplify false --flatten false \
  --palette false --prune-attributes false
# 3. far twin: about 320 leaf triangles, bigger cards, then a decimated trunk
node art/nature/thin_leaves.mjs norm.glb thin.glb 320
blender --background --factory-startup --python-exit-code 1 \
  --python art/nature/decimate_bark.py -- thin.glb dec.glb 0.025
#    (a second pass at 0.35 for the maple, elm, poplar and beech)
npx -y @gltf-transform/cli@4.5.1 optimize dec.glb real-tree-N-lo.glb --compress meshopt \
  --texture-compress webp --texture-size 512 --simplify false --flatten false \
  --palette false --prune-attributes false
```

`<height_m>` and `<ground_frac>` (share of the height buried as roots): linden
`11 0.07`, oak `10 0.1`, elm `12 0.07`, beech `9 0`, poplar `12 0.08`, maple
`8 0`, ginkgo `9 0`, small beech `7.5 0`. The far twins are about 450 to 800
triangles so the low tier stays under its 270k-triangle gate
(`src/game/city/budget.test.ts`).
