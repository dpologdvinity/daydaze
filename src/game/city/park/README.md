# src/game/city/park

Uptown's Park and Gardens as pure data and rules: the lawns, paths, fountain, pond and band shell, the fenced dog park and its off-leash dogs, the wildlife on the lawns and the on-foot park games. `src/client/city/park/` draws what these modules plan. Nothing here imports React or three.js. Coordinates are meters: x east, z south (so -z is north); the park lies north of Park Avenue.

## Files

| File              | What it does                                                                                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `park.ts`         | The park's layout: lawns, paths, fountain, pond, band shell and audience lawn, its furniture, trees, lamps, blockers, undergrowth (`parkGrowth`), worn earth and lily pads. |
| `dogPark.ts`      | The fenced dog yard: fence panels, gate, agility gear, bowl, and the dogs' behavior (`stepDog`, `stepWorld`): roam, sniff, chase, drink, rest and fetch.                    |
| `parkGames.ts`    | The five on-foot park games (Fountain Dash, Petal Hunt, Lantern Memory, Firefly Chase, Stoplight Sprint): courses, limits and the `stepFieldGame` state machine.            |
| `parkWildlife.ts` | The deer, rabbits, fox and doe that pace loops round their pens on the lawns, by quality tier.                                                                              |

Tests sit next to the modules as `*.test.ts`. Everything is deterministic (`../hash.ts`) apart from the dogs, which take a `roll` source so tests can script them.
