# src/game/city/crowd

The city's people on foot, as pure data: who walks the sidewalks and where, who stands talking, who waits outside a club, how each is dressed, which counters are staffed and the far building massing the low tier draws. `src/client/city/crowd/` draws the few nearest the player. Nothing here imports React or three.js. Every routine is a pure function of the shared clock or a fixed seed, so all clients see the same people.

## Files

| File             | What it does                                                                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pedestrians.ts` | Sidewalk and boardwalk walkers: reserved straight routes, pacing, stops (phone, shop, fountain, transit), hours out (`pedestrianOut`) and the nearest-walker query. |
| `streetLook.ts`  | How each walker is dressed: weighted real-street garments, hair and shoes from the wardrobe, costed against the low tier's doll budget (`LO_COST`).                 |
| `chatGroups.ts`  | Standing conversations of two to four people, placed on clear sidewalk strips, with the query for the nearest ones.                                                 |
| `queues.ts`      | The people waiting outside the clubs (`queue: true` buildings) and their two bouncers.                                                                              |
| `schedules.ts`   | Weekly opening hours of staffed counters (shops, carts, cafes) on the city clock, with `serviceOpen` and `nextOpening`.                                             |
| `standIn.ts`     | The low tier's far stand-in: every building's footprint extruded to its height, merged per 320 m sector, and its cost.                                              |

Tests sit next to the modules as `*.test.ts`.
