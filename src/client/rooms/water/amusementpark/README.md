# water/amusementpark

Amusement Park parts, composed by [`../AmusementPark.tsx`](../AmusementPark.tsx),
which owns the ride state machine and the player's seat. Ride tuning, tracks and
pure ride motion are in
[`src/game/venues/water/amusementPark.ts`](../../../../game/venues/water/amusementPark.ts)
(decor footprints in `amusementParkDecor.ts` beside it).

- Rides: `Rides.tsx` (Ferris wheel, carousel, coasters, drop tower, swings,
  teacups, pirate ship, log flume, Haunted House front), `MoreRides.tsx`
  (Scrambler, Starship, Super Slide), `KiddieLand.tsx` (toy train) with its
  `KiddieInfield.tsx` (pond, fountain, flowers).
- Geometry and layout: `models.ts` (merged rails, ties, trough, lattice towers),
  `layout.ts` (booth and turning-ride coordinates).
- Dressing: `Midway.tsx` (booths, prizes, bulb strings), `Fairground.tsx` (food
  carts, lamps, path), `Bulbs.tsx`, `MeshyDecor.tsx` (Meshy models with plain
  stand-ins).
- Instancing helpers: `Instanced.tsx` (struts, boxes, copies), `InstancedModel.tsx`
  (a GLB drawn many times and moved every frame).
- People and attractions: `Npcs.tsx` (tap-to-talk staff and visitors),
  `PhotoBooth.tsx` (walk-up instant photo booth).
