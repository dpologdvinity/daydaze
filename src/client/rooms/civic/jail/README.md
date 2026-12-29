# src/client/rooms/civic/jail

- `build.ts`: Block C's day room and cells merged into one `Kit`: cinderblock walls, barred cell fronts and dividers, bolted tables, a caged TV, the hoop and court, desk gear, signs and floor detail. `HEIGHT`, `DIMS`, `CELL_FRONT` and `CELLS` are exported for `Jail.tsx`, which places bunks, toilets and sconces from them.

The models, lights and Officer Dee are placed by [`../Jail.tsx`](../Jail.tsx). The shared shell helpers are in [`../../real/civic.ts`](../../real/civic.ts).
