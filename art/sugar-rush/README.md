# Sugar Rush: Meshy decor

Two Meshy creative variants, byte-for-byte copies of the optimized GLBs in the
archived creative variants (`variants/creative/fair/`), generated 2026-12-15 (zero new Meshy
credits). They are committed under `public/models/meshy/sugar-rush/` and loaded by
`src/client/rooms/shops/SugarRush.tsx`; where each stands and its size are in
`src/game/venues/dining/sugarRush.ts`.

- `sugar-rush-twisted-ribbon-tree.glb` ([archive](https://github.com/dpologdvinity/daydaze-archive/blob/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative/fair/sugar-rush-twisted-ribbon-tree.glb)): Blackberry Sugar.
  Stands at 0.8x in the north-east corner between the east podium and the bar; its plinth blocks.
- `sugar-rush-candy-moon.glb` ([archive](https://github.com/dpologdvinity/daydaze-archive/blob/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative/fair/sugar-rush-candy-moon.glb)): Peach Moon. Stands at 0.85x
  on a pink acrylic shelf on the back wall over the west podium, out of reach.

Each has 7.2k to 8.2k triangles, two draws and 1024 px textures, a little over the 8000-triangle
prop limit of `qa_glb.mjs` for the tree, so run it with `--max-tris 10000`.

To prove a checkout holds the archived files, run `sha256sum` in the folder and compare:

```text
88ab9d875a61e39b8a586843c6242ba08ebbe5fd5189e99afb7a11e061c6a185  sugar-rush-candy-moon.glb
4677c67b097e36b20cdc0a910c6af0409529a1e1e86f0edc45d7053ad993e522  sugar-rush-twisted-ribbon-tree.glb
```
