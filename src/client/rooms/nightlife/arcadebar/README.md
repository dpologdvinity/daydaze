# nightlife/arcadebar

Player 2, the Arts District arcade bar (styled like a Brooklyn one): dark
painted brick, a tap bar down the east wall and a wall of cabinets. The
cabinets, pinball and air hockey are drawn by the parent scene.

- `build.ts`: shell, bar, token machine, boards and wall dressing merged into
  one Kit; exports `SHELVES` (the bar-back's shelf heights, shared with the
  bottles) and `HEIGHT`. Its "on tap" chalkboard is not tier-aware.
- `Npcs.tsx`: Kit the bartender (her tap calls `onDrink`) and the regulars at
  the cabinets, the pinball row and the air hockey table.

Layout comes from
[`src/game/venues/nightlife/arcadeBar.ts`](../../../../game/venues/nightlife/arcadeBar.ts).
Parent: [`../ArcadeBar.tsx`](../ArcadeBar.tsx). Back to
[nightlife](../README.md).
