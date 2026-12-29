# nightlife/lanoche

La Noche, a Jackson Heights salsa club beside the Velvet Room.

- `build.ts`: wine plaster walls, ceiling rig, maple dance floor, stage with
  PA and congas, tiled east bar, bottle-service tables and signs merged into one
  Kit; exports `IN_X`, `IN_Z` (inner wall faces) and `HEIGHT`. The
  "especiales" board is not tier-aware.
- `MeshyDecor.tsx`: the optional Jade Marigold proscenium on the stage.
- `Npcs.tsx`: Inés on the door, Yara behind the bar (her tap calls `onDrink`),
  Celia, a two-piece band and dancers.

Layout comes from
[`src/game/venues/nightlife/laNoche.ts`](../../../../game/venues/nightlife/laNoche.ts).
Parent: [`../LaNoche.tsx`](../LaNoche.tsx) (models, mirror ball, neon). Back to
[nightlife](../README.md).
