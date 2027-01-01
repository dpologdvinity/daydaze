# Real shrubs, hedges and planters

The city's shrubs, the street hedge section, the sidewalk planters and the
window boxes are downloaded models (Sketchfab, CC0 or CC-BY; credits in
`docs/assets.md` and `src/game/core/credits.ts`). Downloads live in the git-ignored
`art/nature/.cache/shrubs/<name>/in.glb` and are only ever read as data.

| File                              | What                       | Source (Sketchfab)                          | Near tris | Far tris |
| --------------------------------- | -------------------------- | ------------------------------------------- | --------- | -------- |
| `nature/shrub-boxwood`            | clipped boxwood mound      | Hobby Inspirer, CC-BY                       | 12.0k     | 869      |
| `nature/shrub-privet`             | loose privet               | Stuffin3D.com, CC0 (Compact Med. Shrub)     | 13.0k     | 1142     |
| `nature/shrub-laurel`             | dense laurel               | Stuffin3D.com, CC0 (Compact Med. Shrub)     | 10.2k     | 828      |
| `nature/shrub-juniper`            | low juniper mound          | Stuffin3D.com, CC0 (Compact Exotic Shrub)   | 10.1k     | 722      |
| `nature/shrub-flowering`          | mock orange in flower      | hkhalif, CC-BY                              | 9.0k      | 1428     |
| `nature/shrub-rose`               | rose bush                  | RosticOstafi, CC-BY                         | 6.6k      | 1358     |
| `garden/hedge`                    | 1.7 m clipped hedge        | Ingenuitee, CC-BY                           | 280       | 280      |
| `street/planter`                  | planter box, two shrubs    | Poly Haven box, CC0, plus the shrubs above  | 7.0k      | 642      |
| `garden/flower-box`               | window box, 3 geraniums    | Nicholas-3D, CC-BY, in the Poly Haven box   | 3.3k      | 1054     |

The six shrubs are growth kinds (`bush`, `privet`, `laurel`, `juniper`,
`flowering`, `rose` in `src/game/city/park.ts`) drawn by
`src/client/city/CityPark.tsx`: the high tier uses the near twin within 26 m,
everything else the far twin. The hedge, planter and window box keep their old
furniture kinds and file names, so only the files changed.

## Commands

```sh
# near and far twin of one shrub (node = regex of the nodes to keep, "-" = all)
node art/nature/prepare_shrub.mjs in.glb out/shrub-boxwood 0.8 '^Object_(6|10)$' 12000 650 0.03
# one hedge section cut from the long hedge
node art/nature/crop_hedge.mjs in.glb out/hedge.glb -1.1 2.4 1.7 1.0 0.75
# planter or window box: box.glb scale, then plants as file:x:y:z:scale[:yaw]
node art/nature/build_planter.mjs planter-orig.glb out/planter.glb 1,1,1 \
  out/boxwood-mid.glb:-0.28:0.5:0:0.75 out/privet-mid.glb:0.3:0.5:0.02:0.65:1.2
# then, for every output (512 for the far twins):
npx -y @gltf-transform/cli@4.5.1 optimize in.glb out.glb --compress meshopt \
  --texture-compress webp --texture-size 1024 --simplify false --flatten false \
  --palette false --prune-attributes false
```

The scripts need `@gltf-transform/{core,extensions,functions}` and
`meshoptimizer` (run them from a scratch directory that has them installed; the
repo does not depend on them). `planter-orig.glb` is the previous
`street/planter.glb` (the Poly Haven Planter Box 01, with its anthurium plants
dropped by the script); the far planter starts from the previous
`street/planter-lo.glb`.

Leafy surfaces made of open leaf shapes stall edge-collapse simplification, so
`prepare_shrub.mjs` finishes with voxel ("sloppy") simplification; flowers and
leaf cards are thinned instead, like the trees. Searched and rejected:
Poly Haven shrubs (wild saplings), a cypress (dark spiky), and the shrub tiles
pack (a chess-garden scene).
