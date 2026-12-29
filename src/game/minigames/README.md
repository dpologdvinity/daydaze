# src/game/minigames

Pure, deterministic rule modules for the game's sports, water, wildlife, arena,
order-station, and craft minigames, plus the room layouts (floor, blockers,
spawn, door) of the venues that host them. No React or three.js imports; unit
tests sit beside each module as `*.test.ts`. The client UI that drives these
lives in `src/client/rooms/`; the browser minigames (trivia, Midway, Bassline
and others) are in `src/minigames/`.

Conventions: a module keeps its state in an immutable value (`Round`, `Game`,
`Run`...) that a step function returns anew; randomness comes from a seed, so
the same input always ends the same way; timing windows and speeds are in
seconds and meters.

## Modules

| Area                    | Files                                                                                                                                                                                                                                                                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sports and skill        | `bowling`, `curling`, `fieldGoal` and `gridiron` (the field's layout), `gymnastics` (the routine judging the ice and seal shows share), `hoops`, `minigolf`, `penalty`, `skate`, `skeeBall`, `surf`, `tennis`, `volleyball`; `drivingRange` is the range's room layout (the shot rules are `../venues/outdoors/golfRange.ts`) |
| Water, diving, wildlife | `cliffDive`, `dive`, `fishing`, `reefSpotter`, `sirenSong`, `speedSlide`, `waterGuns`                                                                                                                                                                                                                                         |
| Arenas                  | `laserTag`, `paintball` (same rules, another field), `targetRange`                                                                                                                                                                                                                                                            |
| Order stations, cooking | `cookOff`, `haloHalo`, `macaronTower`, `ramen`, `sushiCatch`, `winePour` (the recipe stations use the shared order game in `../economy/orders.ts`)                                                                                                                                                                            |
| Craft, venue activities | `hotelRooftop` (the rooftop's layout), `painting`, `pottery`                                                                                                                                                                                                                                                                  |
