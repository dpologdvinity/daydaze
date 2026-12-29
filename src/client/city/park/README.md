# src/client/city/park

The city's parks, beach and water edge: the park's pond, lawns and fountain, undergrowth, wildlife and butterflies, the dog yard, the beach's bonfires and volleyball, the boardwalk Ferris wheel, the offshore fleet and the Uptown field games, plus the HUD panels and stores that belong to them. Rules and placements are pure code in `src/game/city/park/` ([`park.ts`](../../../game/city/park/park.ts), `dogPark.ts`, `parkGames.ts`, `parkWildlife.ts`) and `src/game/minigames/volleyball.ts`. Mounted from `CityScene.tsx` (see [the city README](../README.md)).

## Park ground and life

| File                           | What it does                                                                                  |
| ------------------------------ | --------------------------------------------------------------------------------------------- |
| `CityPark.tsx`                 | Undergrowth instances (grass, ferns, shrubs, flower beds) plus the fountain's water and spray |
| `ParkGround.tsx`               | The pond with its lathed bank and lily pads, worn ground decals and the fountain's stone      |
| `ParkWildlife.tsx`             | The park's wandering animals, present only near the park                                      |
| `ParkButterflies.tsx`          | The park's butterflies, by day only                                                           |
| `DogPark.tsx`                  | The dog yard: fence, agility gear, bowl, ball and four dogs on the shared simulation          |
| `ParkPanel.tsx`, `parkDesk.ts` | The market stall card, the leash button, and the store (and dog-yard world) behind them       |

## Beach and water

| File                  | What it does                                                         |
| --------------------- | -------------------------------------------------------------------- |
| `BeachLife.tsx`       | Bonfires with flames and log seats, plus the volleyball net and tape |
| `BoardwalkFerris.tsx` | The animated boardwalk Ferris wheel and its motor hum                |
| `Fleet.tsx`           | The offshore fleet of ships at anchor                                |

## Games

| File                                                                                    | What it does                                                                                                 |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `VolleyCourt.tsx`, `VolleyStop.tsx`, `volleySession.ts`                                 | Beach and pool volleyball: the court scene, the score panel, and the match session (`volleySession.test.ts`) |
| `FieldGamesCourse.tsx`, `FieldGamesPanel.tsx`, `fieldGamesSession.ts`, `fieldGames.css` | The Uptown field games: markers and tracking, HUD, and shared state                                          |

## Notes

- Everything mounts only within range of its place, so the rest of the city never pays for it.
- Canvas data attributes (`data-wildlife`, `data-dogs`, `data-fleet`, `data-field-game`, ...) are set here and read by the browser tests.
