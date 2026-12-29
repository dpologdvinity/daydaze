# nightlife/velvet

The Velvet Room, the starting hotel-bar lounge.

- `layout.ts`: measurements in meters (`ROOM`, `HEIGHT`, `BOOTH`, `DANCE`, the
  bar's center and length) shared by the scene and the walkable area.
- `materials.ts`: module-level materials so pieces batch into one mesh.
- `shell.ts`: walls, paneling, ceiling, floor, doors, sconces and pictures;
  exports the wall helpers `onWall` and `sized`.
- `furnish.ts`: plain-geometry furniture and wall dressing (banquette, tables,
  high-top, specials board, chandelier chain).
- `Bar.tsx`: the back bar (Kit) plus the scalloped Meshy counter with a walnut
  fallback, stools, till and bottles.
- `Booth.tsx`: the booth's table and the fallback tufted seat.
- `Props.tsx`: instanced cocktail glasses and drinks (two draw calls).

Parent: [`../VelvetRoom.tsx`](../VelvetRoom.tsx). Back to
[nightlife](../README.md).
