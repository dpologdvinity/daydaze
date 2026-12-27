# src/game

- **What's here**: pure, tested game logic (rooms, minigames, economy, saves, looks, events, age gating).
- **Related**: rendering in `src/client/`, networking in `src/net/`, Worker in `server/`.
- **Start with**: `rooms.ts`, `city/layout.ts`.

Pure, tested game logic: rooms and their layouts, the rules of every minigame, the economy, saves, looks, events and age gating. The React Three Fiber client in `src/client/` stays thin and reads these modules; the network layer is in `src/net/` and the Worker in `server/`.

## Notes

- No React or three.js in this tree. Types, data and math only, so everything runs under the Node test runner (`npm test`).
- Test-first: a bug fix starts with a failing test. A test sits beside its subject as `foo.test.ts`; the tables name a test only where its pairing is not obvious, and not every file has one.
- Age gating goes through `age.ts` and `ADULT_OK` (`src/client/adult.ts`). Alcohol, drugs and 18+ venues stay behind it; see [`effects/`](effects/README.md).
- NPC dialogue is handwritten, never AI-generated; see [`dialogue/`](dialogue/README.md).
- Third-party assets must be in `docs/assets.md` and `credits.ts` (a test checks they match).

## Files

### Rooms, walking and seats

| File                                                                                                               | What it does                                                                                               |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `rooms.ts` (+ `rooms.test.ts`), `roomTypes.ts`                                                                     | Every room: the `RoomId` union, walkable floor, blockers, spawn, portals and the `ROOMS` table, in meters. |
| `area.ts` (+ `area.test.ts`), `areaTypes.ts`                                                                       | Walk areas: surfaces, solid blockers and portals, with clamping and wall-sliding movement.                 |
| `walk.ts` (+ `walk.test.ts`)                                                                                       | 2D ground-plane math: point-in-polygon, clamping to a room's walkable area, stepping and turning.          |
| `walker.ts` (+ `walker.test.ts`)                                                                                   | The player's walking state and its fixed-rate step.                                                        |
| `portals.ts` (+ `portals.test.ts`)                                                                                 | Which portal a point stands in and where a traveler lands in the target room.                              |
| `hotspots.ts`                                                                                                      | Floor spots in a room that open a 2D minigame.                                                             |
| `input.ts` (+ `input.test.ts`)                                                                                     | Maps keyboard codes to a move direction; keys and the touch stick feed the same action.                    |
| `seats.ts` (+ `seats.test.ts`), `seatApproach.ts` (+ `seatApproach.test.ts`), `seatMove.ts` (+ `seatMove.test.ts`) | Every seat, where to walk up to it, and the sit-down and stand-up move of the doll's root.                 |
| `surface.ts` (+ `surface.test.ts`)                                                                                 | Surface materials underfoot for footsteps.                                                                 |
| `chatSpots.ts` (+ `chatSpots.test.ts`)                                                                             | Where standing conversations form inside venues.                                                           |
| `cameraZoom.ts` (+ `cameraZoom.test.ts`)                                                                           | Wheel and pinch zoom on your own character.                                                                |
| `dockActions.ts` (+ `dockActions.test.ts`)                                                                         | The contextual action buttons in the city dock.                                                            |

### Venue layouts

Most venue layout modules live under [`venues/nightlife/`](venues/nightlife/README.md), [`venues/water/`](venues/water/README.md), [`venues/dining/`](venues/dining/README.md), and [`venues/outdoors/`](venues/outdoors/README.md) (plus `karaoke.ts` in [`karaoke/`](karaoke/README.md), `catwalk.ts` in [`events/`](events/README.md), and `hotelRooftop.ts`, `gridiron.ts`, and `drivingRange.ts` in [`minigames/`](minigames/README.md)). See [src/client/rooms](../client/rooms/README.md) for the corresponding scene components and room-specific client code.

| File                           | What it does                              |
| ------------------------------ | ----------------------------------------- |
| `nightlife.test.ts`            | Shared tests across the nightlife venues. |
| `ships.ts` (+ `ships.test.ts`) | The offshore fleet routes and schedules.  |

### Minigame rules

Deterministic, seeded minigame rule sets live in [`minigames/`](minigames/README.md), with hosted/timed shows and runs in [`events/`](events/README.md), karaoke rules and songbook in [`karaoke/`](karaoke/README.md) (built from [`karaoke/book/`](karaoke/book/README.md)), peer/reaction helpers in [`social/`](social/README.md), order tickets in [`economy/`](economy/README.md), barista/boba/feeding/safari/golfRange in [`venues/dining/`](venues/dining/README.md) and [`venues/outdoors/`](venues/outdoors/README.md), and nail colors in [`avatar/`](avatar/README.md).

### Economy, progress and saves

Wallet, prizes, shifts, careers, contracts, challenges, shop, holdings, records, vending, inventory, collections, achievements, and streaks live in [`economy/`](economy/README.md); `garage.ts` is in [`venues/dining/`](venues/dining/README.md); `party.ts` and `npcMemory.ts` are in [`social/`](social/README.md).

| File                                   | What it does                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| `save.ts` (+ `save.test.ts`)           | The local save: shape, localStorage key and a loader that salvages every valid field. |
| `credits.ts` (+ `credits.test.ts`)     | Third-party sources shown in-game; must match `docs/assets.md`.                       |
| `photo.ts` (+ `photo.test.ts`)         | Snapshots: what a saved photo is called and what is written under it.                 |
| `passenger.ts` (+ `passenger.test.ts`) | Car passengers, arranged over the `game` relay.                                       |

### Look and avatar

Body, face, hair, closet, wardrobe, fabrics, jewelry, nails, gaits, and starter looks live in [`avatar/`](avatar/README.md); `nightLook.ts` is in [`venues/nightlife/`](venues/nightlife/README.md); `pet.ts`, `creature.ts`, `creatures.ts`, and `artworks.ts` are in [`venues/outdoors/`](venues/outdoors/README.md); `crowd.ts` is in [`social/`](social/README.md).

| File                                          | What it does                                                         |
| --------------------------------------------- | -------------------------------------------------------------------- |
| `color.ts`                                    | RGB color id check for colors arriving from storage and the network. |
| `hairModels.test.ts`, `headCoverings.test.ts` | Check every hair style and head covering has its 3D models.          |
| `meshyModels.ts` (+ `meshyModels.test.ts`)    | Meshy models loaded by name.                                         |

### Events, time and the world

Weekly club nights and Pride night live in [`events/`](events/README.md); `butterflies.ts` and `zooSounds.ts` are in [`venues/outdoors/`](venues/outdoors/README.md).

| File                                                                | What it does                                                                                           |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `clock.ts` (+ `clock.test.ts`)                                      | Event clocks everyone shares.                                                                          |
| `starfield.ts`, `trackId.ts`, `graphics.ts` (+ tests where present) | The night sky, jukebox track ids (here so rules need not import `src/audio`) and the graphics presets. |
| `typed.ts` (+ `typed.test.ts`)                                      | Type-narrowing helpers so code needs no `as` or `!`.                                                   |
| `age.ts` (+ `age.test.ts`)                                          | The age line: the teen (13+) and adult (18+) tiers and the checks that gate adult content.             |

## Subfolders

| Folder                                            | What it holds                                   |
| ------------------------------------------------- | ----------------------------------------------- |
| [`avatar/`](avatar/README.md)                     | Body, face, hair, closet, wardrobe and looks.   |
| [`cards/`](cards/README.md)                       | Crazy Eights, solo and online.                  |
| [`city/`](city/README.md)                         | The open city: layout, traffic, clock, events.  |
| [`crime/`](crime/README.md)                       | Shoplifting and the crime record.               |
| [`dance/`](dance/README.md)                       | Dance moves, clips and walking pace.            |
| [`dialogue/`](dialogue/README.md)                 | Handwritten NPC line banks and the picker.      |
| [`driving/`](driving/README.md)                   | Car physics, roster and race data.              |
| [`economy/`](economy/README.md)                   | Wallet, shops, shifts, streaks and progress.    |
| [`effects/`](effects/README.md)                   | 18+ substance models.                           |
| [`events/`](events/README.md)                     | Weekly nights, hosted shows, contests and runs. |
| [`food/`](food/README.md)                         | Restaurants, hunger, thirst and delivery.       |
| [`home/`](home/README.md)                         | The player's apartment.                         |
| [`jail/`](jail/README.md)                         | Sentences and bail.                             |
| [`karaoke/`](karaoke/README.md)                   | Karaoke venue, songbook, melody game and duets. |
| [`karaoke/book/`](karaoke/book/README.md)         | The public-domain songbook.                     |
| [`minigames/`](minigames/README.md)               | Deterministic rules for 33 minigames.           |
| [`motion/`](motion/README.md)                     | Ball flight and particle bursts.                |
| [`police/`](police/README.md)                     | The arrest script.                              |
| [`progression/`](progression/README.md)           | Levels, ladders and streak rewards.             |
| [`social/`](social/README.md)                     | Crowds, NPC memory, parties and reactions.      |
| [`speedway/`](speedway/README.md)                 | Speedway tracks, bots, bumper cars.             |
| [`venues/dining/`](venues/dining/README.md)       | Cafes, bakeries, diners and retail shops.       |
| [`venues/nightlife/`](venues/nightlife/README.md) | Bars, clubs, lounges and music rooms.           |
| [`venues/outdoors/`](venues/outdoors/README.md)   | Sports, parks, zoo, farm, museum and studios.   |
| [`venues/water/`](venues/water/README.md)         | Boardwalk, marina, beach and water venues.      |
| [`wanted/`](wanted/README.md)                     | The wanted level.                               |
