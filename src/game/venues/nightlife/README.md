# src/game/venues/nightlife

Pure venue layout and atmosphere modules for bars, lounges, music rooms, and
clubs. No React or three.js imports; unit tests sit beside each module as
`*.test.ts`. Room layouts share one shape: bounds, spawn and exit, a door in
city coordinates, furniture constants, a walkable floor polygon and solid
`BLOCKERS` polygons, all in room-local meters (x east, z south), consumed by
`rooms.ts` and the client scenes.

## Modules

- Bars and lounges: `backRoom` (speakeasy), `rooftop` (the Skylark),
  `tikiBar`, `wineBar`, `jazzClub`, `velvetRoom` (Meshy decor and bar curve),
  `violetHourDecor` (vitrine footprint), `greenHaze` (18+ only, see
  `core/age.ts`).
- Dance clubs: `laNoche`, `lune`, `orbit`, `warehouse` (Bassline),
  `pulseDecor` (Pulse's portal footings), `arcadeBar` (Player 2),
  `clubFloors` (floors shared by Velvet Room, Pulse, Clay Day, Aquarium).
- `musicRooms`: rooms whose track gets the high-audio lift.
- `afterHours`: nightly hidden entrance windows, rotating colors, physical approach checks and cosmetic route discovery receipts. The Back Room and Bassline retain their existing public entrances.
- `nightLook`: the weekly club nights' lighting looks, laser and confetti
  motion math, and decor bounds for walk-in storefronts.
