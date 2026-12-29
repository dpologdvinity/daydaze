# nightlife/rooftop

The Skylark, a rooftop bar 30 m above Nightlife Row.

- `build.ts`: parapet and glass rails, the pergola over the bar, patio
  heaters, bar, back cabinet, high tables, chalk menu, placards and a distant
  water tower merged into one Kit. Exports the deck bounds (`RAIL_X`,
  `RAIL_Z`, `LOBBY_Z`), `STREET_Y` and `COUNTER_Y`. The chalk menu is not
  tier-aware.
- `Npcs.tsx`: Noor at the elevator, Bea at the bar (her tap calls `onDrink`),
  DJ Vesper and four regulars.

Layout comes from
[`src/game/venues/nightlife/rooftop.ts`](../../../../game/venues/nightlife/rooftop.ts).
Parent: [`../RooftopBar.tsx`](../RooftopBar.tsx) (sky, skyline, fire pit,
festoons, Meshy decor). Back to [nightlife](../README.md).
