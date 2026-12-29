# src/game/city

The open city as pure data and rules: the road graph and buildings, the shared clock, daylight, traffic, pedestrians and the scheduled events. `src/client/city/` streams and draws what these modules plan; none of it imports React or three.js.

## Domain layout

The folder is split into eight mirrored subdirectories (`traffic/` through `park/` below) matching `src/client/city/`, with the shared city kernel kept flat at the root:

| Folder       | Contents                                                                                                                                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `(root)`     | Core kernel: `layout`, `plan`, `places`, `spots`, `cells`, `budget`, `lod`, `nearPlane`, `detail`, `sidewalk`, `solidDimensions`, `citySeats`, `citySolids`, `tuning`, `hash`, `instanceTypes`, `districtNames`, `growth`, `venuePlaces.test.ts` |
| `traffic/`   | Cars, driving, taxi, bus, El, transit, gas stations, chase, route/checkpoint/solid helpers, crashes, and street sync/loop/knocks/note                                                                                                            |
| `events/`    | Scheduled and interactive city events: city events, blackout, celebrity, dealer, farmers/night market, fireworks, flash mob, heist, news, parade, band shell/tunes, courier, city finds                                                          |
| `weather/`   | Atmosphere, daylight, city clock, storm, weather, season and season spots                                                                                                                                                                        |
| `buildings/` | Building types, dream architecture & costs, infill, real city costs, facade/crowns, roofs, walk-ins & interior streaming, ground, yards, clutter, wear, beachside decor, boardwalk                                                               |
| `street/`    | Street dressing and props: furniture, poles, street pieces, Meshy assets, blankets, tree look, vegetation, vendors, smoking spots                                                                                                                |
| `crowd/`     | Pedestrians, queues, schedules, chat groups, stand-in, street look                                                                                                                                                                               |
| `park/`      | Park, park games, park wildlife, dog park                                                                                                                                                                                                        |

## Files

### Layout, cells and rendering plans

| File                                                                                                                                                            | What it does                                                                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `layout.ts` (+ `layout.test.ts`)                                                                                                                                | The whole city: road graph, sidewalks, building footprints, walkable surfaces, blockers and street props for every neighborhood (x east, z south). Axis-aligned static data that the renderer and the walk rules both read.                                                   |
| `buildings/buildingTypes.ts`                                                                                                                                    | Building styles, neighborhood ids and surface geometry types.                                                                                                                                                                                                                 |
| `cells.ts` (+ `cells.test.ts`)                                                                                                                                  | The city cut into 64 m cells that the renderer streams near the player.                                                                                                                                                                                                       |
| `plan.ts` (+ `plan.test.ts`)                                                                                                                                    | What the renderer draws for the cells in view: every kind becomes one `InstancedMesh`, so a plan is a handful of draw calls.                                                                                                                                                  |
| `instanceTypes.ts`                                                                                                                                              | Instanced mesh kinds and instance placement types.                                                                                                                                                                                                                            |
| `budget.ts` (+ `budget.test.ts`)                                                                                                                                | What the low tier's streamed city costs to draw from where the player stands.                                                                                                                                                                                                 |
| `tuning.ts`                                                                                                                                                     | Values tuned by ear and by profile; nothing else hardcodes them.                                                                                                                                                                                                              |
| `nearPlane.ts` (+ `nearPlane.test.ts`)                                                                                                                          | The camera's near clip plane for a view a given distance from the player, to keep depth precision.                                                                                                                                                                            |
| `places.ts` (+ `places.test.ts`, `venuePlaces.test.ts`)                                                                                                         | Fast-travel spots, one sidewalk point per neighborhood, for the city map.                                                                                                                                                                                                     |
| `spots.ts` (+ `spots.test.ts`)                                                                                                                                  | Named spots for the `?spot=<building-id>` flag and the screenshot tour.                                                                                                                                                                                                       |
| `buildings/walkInShells.ts`, `buildings/walkIns.ts` (+ `buildings/walkIns.test.ts`)                                                                             | Walk-in venues (`docs/specs/2026-12-04-walk-in-interiors-design.md`): each venue's room-local shell, and the placement registry that puts it on its storefront lot, with its door aperture, wall blockers, floor and threshold, camera walls and the venue a point stands in. |
| `districtNames.ts`                                                                                                                                              | The made-up shop names painted on the district lots, in each district's own language and style.                                                                                                                                                                               |
| `buildings/dream.ts`, `buildings/dreamCosts.ts`, `buildings/dreamCosts.generated.ts`, `buildings/dreamLandmarkCosts.generated.ts` (+ `buildings/dream.test.ts`) | The "dream city" architectural vocabulary fitted to the collision footprints, and its triangle costs. The `.generated.ts` files come from `art/city/` scripts; do not edit.                                                                                                   |

### Infill, yards and ground

| File                                                                             | What it does                                                                                                           |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `buildings/infill.ts` (+ `buildings/infill.test.ts`), `buildings/infillInput.ts` | The infill planner: finds the empty blocks and plans what fills them. The test fails when the generated file is stale. |
| `buildings/infill.generated.ts`                                                  | Generated by `scripts/assets/gen-infill.ts` from `buildings/infill.ts`. Do not edit.                                   |
| `buildings/yards.ts` (+ `buildings/yards.test.ts`)                               | The yards and lanes in the gaps the infill plan leaves, each with a use.                                               |
| `buildings/ground.ts` (+ `buildings/ground.test.ts`)                             | What the ground is underfoot, for footstep sounds.                                                                     |
| `sidewalk.ts` (+ `sidewalk.test.ts`)                                             | Whether a point is on a sidewalk.                                                                                      |
| `buildings/roofs.ts` (+ `buildings/roofs.test.ts`)                               | What a flat roof is made of and what stands on it.                                                                     |
| `buildings/wear.ts` (+ `buildings/wear.test.ts`)                                 | How Main Avenue wears under the El: tire tracks and marks laid out deterministically.                                  |
| `growth.ts` (+ `growth.test.ts`)                                                 | The undergrowth drawn near the player: lawns, beds and grass round street trees.                                       |
| `street/treeLook.ts` (+ `street/treeLook.test.ts`)                               | The leaf color of each street tree, with autumn turns.                                                                 |
| `hash.ts`                                                                        | Stable pseudo-random picks, so a place always dresses the same way on every load.                                      |

### Dressing and street furniture

| File                                                                          | What it does                                                                                                                                   |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `street/dressing.ts` (+ `street/dressing.test.ts`), `street/dressingTypes.ts` | Lit windows, neon signs, awnings, string lights, parked cars, queues, puddles and steam, deterministic.                                        |
| `detail.ts`                                                                   | The detail pass: balconies, fire escapes, rooftop kit, shopfront displays, graffiti, planter foliage and signals.                              |
| `street/furniture.ts` (+ `street/furniture.test.ts`)                          | Street furniture drawn instanced by `src/client/city/street/CityFurniture.tsx`: per-kind draw rules and spots.                                 |
| `street/streetPieces.ts` (+ `street/streetPieces.test.ts`)                    | Where the Downtown City MegaKit's street pieces go.                                                                                            |
| `buildings/clutter.ts` (+ `buildings/clutter.test.ts`)                        | Sidewalk clutter clusters (bags, bikes, boxes), utility poles with their lines, and wall-mounted AC units and fire escapes.                    |
| `street/vegetation.ts` (+ `street/vegetation.test.ts`)                        | Street greenery families: door pots, hedge runs, planter strips, climbing ivy, window boxes, curb grass.                                       |
| `buildings/facade.ts` (+ `buildings/facade.test.ts`)                          | Doors, window frames, shop fronts, cornices and window sills on the flat street faces of the dream bodies, in the gaps authored windows leave. |
| `traffic/streetLoop.ts`                                                       | Shared arc-length street loops: rounded corners, dwell and pooled poses.                                                                       |
| `crowd/queues.ts` (+ `crowd/queues.test.ts`)                                  | The people waiting outside the clubs and the bouncers.                                                                                         |
| `weather/seasonSpots.ts` (+ `weather/seasonSpots.test.ts`)                    | Where the seasonal dressings go: fairy lights, the Plaza tree, lantern strings.                                                                |
| `weather/season.ts` (+ `weather/season.test.ts`)                              | Seasons and holidays from the city's New York calendar date.                                                                                   |

### Time and daylight

| File                                                   | What it does                                                           |
| ------------------------------------------------------ | ---------------------------------------------------------------------- |
| `weather/cityClock.ts` (+ `weather/cityClock.test.ts`) | The one shared clock: every player sees New York time.                 |
| `weather/daylight.ts` (+ `weather/daylight.test.ts`)   | Day and night on that clock: sky, fog, light colors and neon by night. |

### People, traffic and transit

| File                                                                                | What it does                                                                                                                        |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `crowd/pedestrians.ts` (+ `crowd/pedestrians.test.ts`)                              | People walking the sidewalks, as a pure function of time so every client agrees.                                                    |
| `crowd/streetLook.ts`                                                               | How each walker is dressed: wardrobe `wear` codes, hair and shoes from weighted street pools, costed against the low tier's budget. |
| `crowd/chatGroups.ts` (+ `crowd/chatGroups.test.ts`)                                | Standing conversations on the sidewalks.                                                                                            |
| `traffic/traffic.ts` (+ `traffic/traffic.test.ts`)                                  | City traffic: cars follow lanes, brake for cars, lights and people, and turn at junctions.                                          |
| `traffic/trafficSync.ts` (+ `traffic/trafficSync.test.ts`)                          | Shared traffic: a reference fleet every client steps on the shared clock.                                                           |
| `traffic/drive.ts` (+ `traffic/drive.test.ts`)                                      | Driving your own car on the streets: curbs and traffic are solid.                                                                   |
| `traffic/carHits.ts` (+ `traffic/carHits.test.ts`)                                  | Braking distance and what a car does to a person at a given speed; each reaction ends in a get-up.                                  |
| `traffic/streetKnocks.ts` (+ `traffic/streetKnocks.test.ts`)                        | What a car does to people on the street: a knocked walker falls, gets up and walks on.                                              |
| `traffic/taxi.ts` (+ `traffic/taxi.test.ts`)                                        | Taxi fares and routes over the road graph.                                                                                          |
| `traffic/gasStations.ts` (+ `traffic/gasStations.test.ts`)                          | Gas stations: pump layout, tank range and fill-up prices.                                                                           |
| `traffic/el.ts` (+ `traffic/el.test.ts`)                                            | The El: an elevated train on a fixed timetable that depends only on the clock.                                                      |
| `traffic/transit.ts` (+ `traffic/transit.test.ts`, `traffic/transitAssets.test.ts`) | Line 1, a deterministic street loop with timetable and poses on one arc-length path.                                                |
| `street/vendors.ts` (+ `street/vendors.test.ts`)                                    | Street-food stops, menus and walk-up rules.                                                                                         |

### Places and scheduled events

| File                                                                                              | What it does                                                                                                               |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `park/park.ts` (+ `park/park.test.ts`)                                                            | Uptown's Park and Gardens: paths, fountain, pond, lawns.                                                                   |
| `events/bandShell.ts` (+ `events/bandShell.test.ts`), `events/bandTunes.ts`, `street/blankets.ts` | The park band shell, what the band plays (public-domain tunes arranged as timed events) and the picnic blankets and seats. |
| `park/parkWildlife.ts` (+ `park/parkWildlife.test.ts`)                                            | Deer, a fox, rabbits and a doe on the park lawns.                                                                          |
| `park/dogPark.ts` (+ `park/dogPark.test.ts`)                                                      | Uptown's dog park: fence, gate, agility pieces and off-leash dogs.                                                         |
| `events/farmersMarket.ts` (+ `events/farmersMarket.test.ts`)                                      | The weekend farmers market stalls.                                                                                         |
| `events/nightMarket.ts` (+ `events/nightMarket.test.ts`)                                          | The Chinatown and Koreatown night market square.                                                                           |
| `buildings/boardwalk.ts`                                                                          | Beachside's boardwalk: storefronts, plank deck, benches and lamps.                                                         |
| `events/fireworks.ts` (+ `events/fireworks.test.ts`)                                              | The hourly fireworks show over Beachside, deterministic on the clock.                                                      |
| `events/parade.ts` (+ `events/parade.test.ts`)                                                    | The Pride parade along the boardwalk, deterministic on the clock.                                                          |
| `traffic/chase.ts` (+ `traffic/chase.test.ts`)                                                    | A police chase through downtown, one per 40-minute slot.                                                                   |
| `events/heist.ts` (+ `events/heist.test.ts`)                                                      | A heist at City Trust: robbers, a getaway car and squad cars.                                                              |
| `events/dealer.ts` (+ `events/dealer.test.ts`)                                                    | The street dealer's corner spot. Sells weed to 18+ players only; see Notes.                                                |
| `street/smokingSpots.ts` (+ `street/smokingSpots.test.ts`)                                        | Outdoor and rooftop smoking spots after dark, behind `ADULT_OK`.                                                           |

## Notes

- `events/dealer.ts` and `street/smokingSpots.ts` are adult-tier: reach them only behind `ADULT_OK` (`src/client/adult.ts`, rules in [`../core/age.ts`](../core/age.ts)).
- Everything shared across players (traffic, the El, fireworks, the parade, pedestrians) is a pure function of the shared clock, so nothing needs to be stored or synced beyond the time.
- Generated files (`*.generated.ts`) are rewritten by scripts; edit their source instead.

## Car crashes

Ambient traffic and the player's city car resolve oriented-box contacts at 50 Hz.
Damage to owned cars persists, and Daydaze Motors repairs the selected car for
coins. Ambient drivers honk after a crash. Other drivers within 25 meters
increase police heat when the player is at fault.

Crash outcomes are local to each client in online play. The shared reference
fleet continues to follow the timetable, so traffic reconciled out of sight
returns to its reference state. The bus and food truck on fixed service routes
and scripted event vehicles retain their route and existing obstacle behavior.
