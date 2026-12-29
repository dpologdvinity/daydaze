# src/client/city

The open city: `CityScene.tsx` streams the ground, life and authored architecture around the player, and the rest draws the streets, transit, traffic, parks, beach and events, plus the HUD panels that belong to them. Layout and rules live in `src/game/city/` (`layout.ts`, `plan.ts`, `weather/daylight.ts`, `traffic/el.ts`, `traffic/carHits.ts` and friends); this folder only draws and wires them up.

## Domain layout

The folder is split into seven mirrored subdirectories matching `src/game/city/`, with scene/instancing kernel files kept flat at the root:

| Folder       | Contents                                                                                                                                                                                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `(root)`     | Core scene and helpers: `CityScene`, `CityJoystick`, `here`, `bake`, `dispose`, `meshes`, `shaders`, `worldTexture`, `instancedProps`, `preloadNear`, `SidewalkTrips`, `cityStaticStore`, `labelAtlas`, `signAtlas.test.ts`, `signLights`, `contactPads`, `sunShaftsState` |
| `traffic/`   | Cars, driving HUD, dealership, taxi, bus, El, transit, gas stations, chase, pursuit, wheels, crash visuals, parked cars, car approach/bodies/lamps                                                                                                                         |
| `events/`    | Band shell, city finds, news, courier, crowd events, farmers/night market, fireworks, grid events, heist, parade, records panel, street dealer, event clocks                                                                                                               |
| `weather/`   | Sky, HDRI, daylight, season, seasonal dressing, rain, height fog, dust motes, storm audio, wet surface                                                                                                                                                                     |
| `buildings/` | Real buildings, facade/crowns, awnings, dream meshes, walk-in shells/interiors/visibility, avenue wear, material detail, sidewalk look, ocean, outskirts                                                                                                                   |
| `street/`    | Street furniture, trees/pits, curb ramps, wires, signs, regulation signs, Meshy decor/street/facade props, parols, street pieces/merge, street food, food vendors, smoking                                                                                                 |
| `crowd/`     | Pedestrians, queue crowd, chat groups, square life, far stand-in                                                                                                                                                                                                           |
| `park/`      | Park ground, park panel/desk, butterflies, wildlife, dog park, beach life, boardwalk Ferris, fleet, volley court/stop, field games                                                                                                                                         |

## Files

### Scene, sky and ground

| File                                                     | What it does                                                                                            |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `CityScene.tsx`                                          | Streams the city's ground, life and authored architecture around the player                             |
| `weather/CitySky.tsx`                                    | Night sky dome with clouds, street glow, skyline ring and twinkling stars                               |
| `weather/CityHdri.tsx`                                   | The night HDRI (high tier only), its own file so the loaders load on demand                             |
| `buildings/Ocean.tsx`                                    | The sea south of the waterline: emissive plane with moonlit glints and a surf line                      |
| `buildings/Outskirts.tsx`                                | The countryside past the city edge on the north, west and east                                          |
| `CityJoystick.tsx`                                       | Touch stick for walking the city                                                                        |
| `weather/daylight.ts` (+ `weather/daylight.test.ts`)     | The city's day and night in the client: the hour (own clock or `?time=`), its light and shared uniforms |
| `weather/season.ts`                                      | The city's New York date, with an optional preview date                                                 |
| `events/eventClocks.ts` (+ `events/eventClocks.test.ts`) | Event clocks: real, or held still `s` seconds into an event with a URL flag, for screenshots            |
| `here.ts`                                                | Where the player is in the city (neighborhood, park flag); read by HUD and audio                        |
| `preloadNear.ts`                                         | Starts fetching a part's models when the player comes within range, before it draws                     |

### Streets, buildings and instancing

| File                                                           | What it does                                                                                                                                                                                   |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `meshes.ts`                                                    | Builds the instanced meshes and materials, one per plan `Kind`                                                                                                                                 |
| `buildings/facades.ts`                                         | Building wall materials, one per facade family                                                                                                                                                 |
| `worldTexture.ts`                                              | Loads the tiling surface texture sets and maps them onto boxes by world position                                                                                                               |
| `buildings/sidewalkLook.ts`                                    | How sidewalks look, shared by the strips and the corner blocks                                                                                                                                 |
| `labelAtlas.ts`                                                | Draws every sign and ad name into one atlas texture                                                                                                                                            |
| `shaders.ts`                                                   | Shader patches that animate instanced materials (blink, flicker, steam, sway, bob)                                                                                                             |
| `bake.ts` (+ `bake.test.ts`)                                   | Merges many copies of one small shape into a single geometry                                                                                                                                   |
| `contactPads.ts`                                               | Baked ambient occlusion on Performance: soft dark pads under cars and furniture                                                                                                                |
| `instancedProps.ts`                                            | Places a downloaded model at a few spots as instanced meshes                                                                                                                                   |
| `dispose.ts`                                                   | Teardown for instanced layers drawn from downloaded models                                                                                                                                     |
| `DreamLandmarks.tsx`                                           | Unique textured addresses as static glTF scenes                                                                                                                                                |
| `buildings/dreamMeshes.ts` (+ `buildings/dreamMeshes.test.ts`) | Static architectural instances that stream between districts                                                                                                                                   |
| `street/StreetPieces.tsx`                                      | Street dressing from the Quaternius City MegaKit                                                                                                                                               |
| `street/streetMerge.ts` (+ `street/streetMerge.test.ts`)       | Merges the street pieces in view into one geometry per material                                                                                                                                |
| `street/CityFurniture.tsx`                                     | Lamp posts, hydrants, bins, benches, mailboxes, meters, shelters and signs                                                                                                                     |
| `buildings/AvenueWear.tsx`                                     | How Main Avenue wears under the El: tire tracks, stains, patches, drains, manholes                                                                                                             |
| `weather/SeasonalDressing.tsx`                                 | Seasonal dressing: fairy-light swags, the Plaza tree and more                                                                                                                                  |
| `crowd/SquareLife.tsx`                                         | Downtown's square: fountain, benches, bus shelter with a map board                                                                                                                             |
| `street/Parols.tsx`                                            | Little Manila's swaying parol lanterns                                                                                                                                                         |
| `events/NightMarket.tsx`                                       | The night market: stalls, lanterns, steam and nearby vendors                                                                                                                                   |
| `events/LittleManilaPlaza.tsx`                                 | Little Manila plaza: heritage paving inlay, curbs, festival string lights, night glow pools and rear acoustic stage props                                                                      |
| `street/MeshyDecor.tsx`                                        | Meshy decor in the streets (food-street canopy and awning, moon gate, roof finial, skyline roof crowns, bay and frieze, sundial, skyline B's hotel canopy, grille, roof planters and pavilion) |
| `street/StreetFood.tsx` (+ `street/streetFoodModels.test.ts`)  | Street-food carts, truck motion and nearby vendors                                                                                                                                             |
| `street/FoodVendorPanel.tsx`, `street/foodVendors.ts`          | The walk-up food menus and their shared counter state                                                                                                                                          |

### Parks, beach and wildlife

| File                                                                   | What it does                                                              |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `park/CityPark.tsx`                                                    | Undergrowth (grass tufts, lawns, tree pits, dune grass) and the park pond |
| `street/CityTrees.tsx`                                                 | Street trees from Quaternius' Textured Stylized Trees                     |
| `events/BandShell.tsx`, `events/BandPanel.tsx`, `events/bandDesk.ts`   | The park band shell, its overlay card and the state between them          |
| `park/DogPark.tsx`                                                     | The dog yard: fence, agility gear, water bowl                             |
| `events/FarmersMarket.tsx`                                             | The Uptown farmers market stalls                                          |
| `park/ParkPanel.tsx`, `park/parkDesk.ts`                               | The market vendor's greeting and the let-pet-off-leash state              |
| `park/ParkButterflies.tsx`                                             | The park's butterflies, by day and only near the player                   |
| `park/ParkWildlife.tsx`                                                | The park's wandering animals, present only near the park                  |
| `park/BeachLife.tsx`                                                   | Beachside sand dressing: bonfires, log seats, the volleyball court        |
| `park/BoardwalkFerris.tsx`                                             | The boardwalk Ferris wheel                                                |
| `park/Fleet.tsx`                                                       | The offshore fleet of ships at anchor                                     |
| `park/VolleyCourt.tsx`, `park/VolleyStop.tsx`, `park/volleySession.ts` | Beach and pool volleyball: the court, the match panel and the session     |
| `events/Fireworks.tsx`                                                 | The Beachside fireworks show from the pure schedule                       |
| `events/Parade.tsx`                                                    | The Pride parade floats on the boardwalk                                  |

### Transit and cars

| File                                                                                                                                                                                  | What it does                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `traffic/ElLine.tsx`, `traffic/ElRide.tsx`, `traffic/ElPanel.tsx`, `traffic/elLayout.ts`, `traffic/elStore.ts`                                                                        | The El: trestle and stations, the ride as fast travel, the dock panel, shared layout and the ride store |
| `traffic/CityTransit.tsx`, `traffic/BusPanel.tsx`, `traffic/busRide.ts`, `traffic/transitModels.ts`                                                                                   | The Line 1 bus and stops, the arrival sign and ride controls, the scene/HUD bridge and merged models    |
| `traffic/TaxiRide.tsx`, `traffic/TaxiPanel.tsx`, `traffic/taxiStore.ts`                                                                                                               | Hailing a taxi, its ride card and the store between them                                                |
| `traffic/Traffic.tsx`, `traffic/trafficBodies.ts`                                                                                                                                     | Lane traffic on one simulation, instanced from downloaded car bodies                                    |
| `traffic/ParkedCars.tsx`                                                                                                                                                              | Cars parked along Downtown's curbs                                                                      |
| `traffic/PlayerCar.tsx`, `traffic/CityDrivePanel.tsx`, `traffic/CarPicker.tsx`, `traffic/carApproach.ts` (+ `traffic/carApproach.test.ts`)                                            | Your own car: driving, the driving HUD, the garage and paint picker, and walking to it                  |
| `traffic/DealershipPanel.tsx`                                                                                                                                                         | The dealership price list and purchase                                                                  |
| `traffic/FuelStop.tsx`, `traffic/GasStations.tsx`                                                                                                                                     | The gas pump prompt and the gas stations                                                                |
| `traffic/carBodies.ts` (+ `traffic/carBodies.test.ts`), `traffic/carGeometry.ts` (+ `traffic/jeepneyWheel.test.ts`), `traffic/wheelPlacement.ts` (+ `traffic/wheelPlacement.test.ts`) | Loading car bodies, the jeepney's merged geometry and wheel placement                                   |
| `traffic/carExtras.ts`, `traffic/carLamps.ts`, `traffic/carGlow.ts`                                                                                                                   | Session-only radio and headlights, the player car's lamps, and the traffic's lamp glow                  |
| `traffic/CarHits.tsx`, `traffic/streetHits.ts`, `SidewalkTrips.tsx`                                                                                                                   | Cars and people knocking each other, shared street hits, and a rare sidewalk trip                       |

### People, crime and other panels

| File                                                | What it does                                                                                 |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `crowd/Pedestrians.tsx`                             | Pedestrians and pets following scripted paths or reacting to cars                            |
| `crowd/ChatGroups.tsx`                              | Standing conversations on the sidewalks, nearest few as dolls                                |
| `crowd/QueueCrowd.tsx`                              | The people queuing outside the clubs                                                         |
| `traffic/Chase.tsx`, `traffic/PlayerPursuit.tsx`    | The police car chase and the local unit responding to player heat                            |
| `events/Heist.tsx`                                  | The City Trust heist as seen on the street                                                   |
| `events/CrowdEvents.tsx`                            | The plaza flash mob and the celebrity sighting, as instanced crowds                          |
| `events/GridEvents.tsx`                             | The substation and its beacon while a blackout is on (sagging lights are in `CityScene.tsx`) |
| `events/StreetDealer.tsx`                           | The street dealer's corner; her shop opens only at 18+                                       |
| `street/SmokeWisps.tsx`, `street/SmokingPrompt.tsx` | Instanced smoke wisps and the outdoor smoking prompt (after dark at 18+)                     |
| `events/RecordsPanel.tsx`                           | The Vinyl Vault panel: preview and buy records                                               |

## Notes

- Everything here runs on the low-tier budget (250 draw calls, 600k triangles, at most 4 real lights): layers are instanced or merged, skipped past a draw distance, and frame callbacks avoid allocating (scratch objects are reused; a few reload or event paths do allocate).
