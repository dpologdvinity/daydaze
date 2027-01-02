# src/game

- **What's here**: pure, tested game logic (rooms, minigames, economy, saves, looks, events, age gating).
- **Related**: rendering in `src/client/`, networking in `src/net/`, Worker in `server/`.
- **Start with**: `rooms.ts`, `city/layout.ts`.

Pure, tested game logic: rooms and their layouts, the rules of every minigame, the economy, saves, looks, events and age gating. The React Three Fiber client in `src/client/` stays thin and reads these modules; the network layer is in `src/net/` and the Worker in `server/`.

## Notes

- No React or three.js in this tree. Types, data and math only, so everything runs under the Node test runner (`npm test`).
- Test-first: a bug fix starts with a failing test. A test sits beside its subject as `foo.test.ts`; the tables name a test only where its pairing is not obvious, and not every file has one.
- Age gating goes through `core/age.ts` and `ADULT_OK` (`src/client/adult.ts`). Alcohol, drugs and 18+ venues stay behind it; see [`effects/`](effects/README.md).
- NPC dialogue is handwritten, never AI-generated; see [`dialogue/`](dialogue/README.md).
- Third-party assets must be in `docs/assets.md` and `core/credits.ts` (a test checks they match).

## Files

### Rooms, walking and seats

| File                                                                       | What it does                                                                                                 |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `rooms.ts` (+ `rooms.test.ts`), `roomWaypoints.ts`                         | Every room: the `RoomId` union, walkable floor, blockers, spawn, portals and the `ROOMS` table, in meters.   |
| `area.ts` (+ `area.test.ts`)                                               | Walk areas: surfaces, solid blockers and portals, with clamping and wall-sliding movement.                   |
| `walker.ts` (+ `walker.test.ts`), `walker3d.ts`, `walkRoute.ts`            | The player's walking state, 3D step, routing and fixed-rate step.                                            |
| `portals.ts` (+ `portals.test.ts`), `reachFill.ts` (+ `reachFill.test.ts`) | Which portal a point stands in, where a traveler lands, and reachability fills.                              |
| `firstNight.ts` (+ test)                                                   | The first session's night out: three short Street/Fame/Hustle paths, the saved pick and one-time completion. |
| `hotspots.ts`                                                              | Floor spots in a room that open a 2D minigame.                                                               |
| `seats.ts` (+ `seats.test.ts`), `seatMove.ts` (+ `seatMove.test.ts`)       | Every seat, and the sit-down and stand-up move of the doll's root.                                           |
| `seatSolids.ts`                                                            | Solid volumes generated for seats.                                                                           |
| `chatSpots.ts` (+ `chatSpots.test.ts`)                                     | Where standing conversations form inside venues.                                                             |
| `graphics.ts` (+ `graphics.test.ts`)                                       | Graphics quality presets.                                                                                    |
| `save.ts` (+ `save.test.ts`, `save.property.test.ts`)                      | The local save: shape, localStorage key and a loader that salvages every valid field.                        |

### Venue layouts

Most venue layout modules live under [`venues/nightlife/`](venues/nightlife/README.md), [`venues/water/`](venues/water/README.md), [`venues/dining/`](venues/dining/README.md), and [`venues/outdoors/`](venues/outdoors/README.md) (plus `karaoke/karaoke.ts` in [`karaoke/`](karaoke/README.md), `events/catwalk.ts` in [`events/`](events/README.md), and `minigames/hotelRooftop.ts`, `minigames/gridiron.ts`, and `minigames/drivingRange.ts` in [`minigames/`](minigames/README.md)). Cross-cutting layout checks live in [`checks/`](checks/README.md). See [src/client/rooms](../client/rooms/README.md) for the corresponding scene components and room-specific client code.

### Minigame rules

Deterministic, seeded minigame rule sets live in [`minigames/`](minigames/README.md), with hosted/timed shows and runs in [`events/`](events/README.md), karaoke rules and songbook in [`karaoke/`](karaoke/README.md) (built from [`karaoke/book/`](karaoke/book/README.md)), peer/reaction helpers in [`social/`](social/README.md), order tickets in [`economy/`](economy/README.md), barista/boba/feeding/safari/golfRange in [`venues/dining/`](venues/dining/README.md) and [`venues/outdoors/`](venues/outdoors/README.md), and nail colors in [`avatar/`](avatar/README.md).

### Economy, progress, hobbies and saves

Wallet, prizes, shifts, careers, contracts, challenges, shop, holdings, records, vending, inventory, collections, achievements, and streaks live in [`economy/`](economy/README.md); cooking, crafting, journals, museum donations/trails, pet training, and restoration live in [`hobbies/`](hobbies/README.md); `venues/dining/garage.ts` is in [`venues/dining/`](venues/dining/README.md); `social/party.ts` and `social/npcMemory.ts` are in [`social/`](social/README.md); snapshots live in [`photo/`](photo/README.md); ships, passengers, and dock actions live in [`travel/`](travel/README.md).

### Look and avatar

Body, face, hair, closet, wardrobe, fabrics, jewelry, nails, gaits, starter looks, closet saves, photo booth rules, and asset checks live in [`avatar/`](avatar/README.md); `venues/nightlife/nightLook.ts` is in [`venues/nightlife/`](venues/nightlife/README.md); `venues/outdoors/pet.ts`, `venues/outdoors/creature.ts`, `venues/outdoors/creatures.ts`, and `venues/outdoors/artworks.ts` are in [`venues/outdoors/`](venues/outdoors/README.md); `social/crowd.ts` is in [`social/`](social/README.md); Meshy model registries live in [`city/`](city/README.md).

### Events, time and the world

Weekly club nights, Pride night, and stargazing live in [`events/`](events/README.md); `venues/outdoors/butterflies.ts` and `venues/outdoors/zooSounds.ts` are in [`venues/outdoors/`](venues/outdoors/README.md); shared pure kernel helpers (`age`, `clock`, `color`, `credits`, `exposure`, `starfield`, `trackId`, `typed`, `walk`, etc.) live in [`core/`](core/README.md).

## Subfolders

| Folder                                            | What it holds                                   |
| ------------------------------------------------- | ----------------------------------------------- |
| [`avatar/`](avatar/README.md)                     | Body, face, hair, closet, wardrobe and looks.   |
| [`cards/`](cards/README.md)                       | Crazy Eights, solo and online.                  |
| [`checks/`](checks/README.md)                     | Cross-cutting venue and asset test checks.      |
| [`city/`](city/README.md)                         | The open city: layout, traffic, clock, events.  |
| [`core/`](core/README.md)                         | Pure acyclic kernel types, math and helpers.    |
| [`crime/`](crime/README.md)                       | Shoplifting and the crime record.               |
| [`dance/`](dance/README.md)                       | Dance moves, clips and walking pace.            |
| [`dialogue/`](dialogue/README.md)                 | Handwritten NPC line banks and the picker.      |
| [`driving/`](driving/README.md)                   | Car physics, roster and race data.              |
| [`economy/`](economy/README.md)                   | Wallet, shops, shifts, streaks and progress.    |
| [`effects/`](effects/README.md)                   | 18+ substance models.                           |
| [`events/`](events/README.md)                     | Weekly nights, hosted shows, contests and runs. |
| [`food/`](food/README.md)                         | Restaurants, hunger, thirst and delivery.       |
| [`health/`](health/README.md)                     | Cold stages, sneeze args and contagion reach.   |
| [`hobbies/`](hobbies/README.md)                   | Cooking, crafting, journals, museum and pets.   |
| [`home/`](home/README.md)                         | The player's apartment.                         |
| [`jail/`](jail/README.md)                         | Sentences and bail.                             |
| [`karaoke/`](karaoke/README.md)                   | Karaoke venue, songbook, melody game and duets. |
| [`karaoke/book/`](karaoke/book/README.md)         | The public-domain songbook.                     |
| [`minigames/`](minigames/README.md)               | Deterministic rules for 33 minigames.           |
| [`motion/`](motion/README.md)                     | Ball flight and particle bursts.                |
| [`photo/`](photo/README.md)                       | Saved photo names, captions and assignments.    |
| [`police/`](police/README.md)                     | The arrest script.                              |
| [`progression/`](progression/README.md)           | Levels, ladders and streak rewards.             |
| [`social/`](social/README.md)                     | Crowds, NPC memory, parties and reactions.      |
| [`speedway/`](speedway/README.md)                 | Speedway tracks, bots, bumper cars.             |
| [`travel/`](travel/README.md)                     | Ships, car passengers and city dock actions.    |
| [`venues/dining/`](venues/dining/README.md)       | Cafes, bakeries, diners and retail shops.       |
| [`venues/nightlife/`](venues/nightlife/README.md) | Bars, clubs, lounges and music rooms.           |
| [`venues/outdoors/`](venues/outdoors/README.md)   | Sports, parks, zoo, farm, museum and studios.   |
| [`venues/water/`](venues/water/README.md)         | Boardwalk, marina, beach and water venues.      |
| [`wanted/`](wanted/README.md)                     | The wanted level.                               |
