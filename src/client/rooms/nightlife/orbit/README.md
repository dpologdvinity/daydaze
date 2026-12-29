# nightlife/orbit

Orbit 9, the space-station club on Gallery Row.

- `build.ts`: starry ceiling, panel seams and LED strips, pinball machines,
  planet neon, coin-price board and signs merged into one Kit atop the window
  wall and stage. Exports the shell constants (`X`, `FRONT`, `CEILING_Y`) and
  `spaceCarpet`, the floor's space-print texture.
- `MeshyDecor.tsx`: the optional lounge island and the hanging orrery.
- `Npcs.tsx`: Vesper on the airlock, Nova behind the soda bar (her tap calls
  `onDrink`), DJ Kepler, two regulars and four dancers.

Layout comes from
[`src/game/venues/nightlife/orbit.ts`](../../../../game/venues/nightlife/orbit.ts).
Parent: [`../Orbit.tsx`](../Orbit.tsx) (walls, window, planet and stars, bar,
lounge, LED floor). Back to [nightlife](../README.md).
