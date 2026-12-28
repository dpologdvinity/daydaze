# src/client/rooms

One 3D scene per room. Each `<Room>.tsx` under a domain folder here (`shops/`, `nightlife/`, `activities/`, `water/`, `home/`, `civic/`) is the scene `World.tsx` loads (lazily) for a `RoomId` from `src/game/rooms.ts`; the room's data (portals, pads, NPCs, hints) lives in `src/game/`. A room's lowercase folder holds its extras: game panels, `session.ts` state for its minigame, NPCs and sub-scenes. `shared/` is the kit every room uses and `real/` holds the shared real-shop kit. Adding a room needs the checklist in `AGENTS.md` (`RoomId`, `ROOMS`, `rooms.test.ts`, `ROOM_HINTS`, `ROOM_SHOTS`, `SCENES`, a city door).

For the corresponding pure layout data and venue rules, see [Venue layouts in src/game](../../game/README.md#venue-layouts).

## Domain folders

| Folder                        | Contents                                                                                                       |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `shops/`                      | Food, cafés, bakeries, florist, salon, shops, dealership and retail venues                                     |
| `nightlife/`                  | Clubs, bars, lounges, karaoke, speakeasy and weekly-night helpers (`NightDecor`, `NightSignature`, `useNight`) |
| `activities/`                 | Sports, arenas, parks, plaza, museums, studios, events, drive-in, haunted house, speedway and `StarDome`       |
| `water/`                      | Waterfront, beach, ocean, aquarium, marina, yacht, surf, water park, amusement park and mini golf              |
| `home/`                       | Player apartment, photos, uses, aquascape, crafting, cooking, carry hook and `homeUses`                        |
| `civic/`                      | Hospital, jail and police precinct                                                                             |
| `real/`                       | Shared real-shop storefront/prop kit used across domains                                                       |
| [`shared/`](shared/README.md) | The shared room kit (floor, batching, neon, NPCs, props); `shared/game3d/` is the in-world game kit            |

## Room subfolders (within their domain)

Most folders hold `*Panel.tsx` overlays (mounted by [`../ui/panels/RoomPanels.tsx`](../ui/README.md)), `session.ts` (client game state), `Npcs.tsx` and layout or art files. The main file is the scene that imports them.

| Folder                        | The room                                                                                                                                                                                                   | Main file                     |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `water/amusementpark/`        | Amusement Park: midway, rides, kiddie land                                                                                                                                                                 | `water/AmusementPark.tsx`     |
| `water/aquarium/`             | Aquarium: fish tanks, reef panel, seal show                                                                                                                                                                | `water/Aquarium.tsx`          |
| `nightlife/arcadebar/`        | Player 2, the Arts District arcade bar (NPCs)                                                                                                                                                              | `nightlife/ArcadeBar.tsx`     |
| `nightlife/backroom/`         | The Back Room speakeasy (card game panel)                                                                                                                                                                  | `nightlife/BackRoom.tsx`      |
| `water/boardwalk/`            | Boardwalk Arcade: Skee-Ball                                                                                                                                                                                | `water/BoardwalkArcade.tsx`   |
| `activities/bowling/`         | Glow Bowl blacklit bowling alley                                                                                                                                                                           | `activities/Bowling.tsx`      |
| `activities/catwalk/`         | Catwalk runway show                                                                                                                                                                                        | `activities/Catwalk.tsx`      |
| `nightlife/cellar/`           | Cellar 214 wine bar: pour game                                                                                                                                                                             | `nightlife/WineBar.tsx`       |
| `activities/courtside/`       | Courtside Club tennis                                                                                                                                                                                      | `activities/Courtside.tsx`    |
| `water/cove/`                 | Mermaid Cove lagoon, mermaid and shells                                                                                                                                                                    | `water/MermaidCove.tsx`       |
| `activities/dome/`            | The Dome basketball arena                                                                                                                                                                                  | `activities/Dome.tsx`         |
| `shops/espresso/`             | Espresso Lab barista panel                                                                                                                                                                                 | `shops/EspressoLab.tsx`       |
| `activities/farm/`            | Sunny Acres Farm: crop plots                                                                                                                                                                               | `activities/Farm.tsx`         |
| `shops/florist/`              | Petal & Stem florist: bouquet game                                                                                                                                                                         | `shops/Florist.tsx`           |
| `shops/food/`                 | Shared `shops/food/FoodRoom.tsx` shell plus the food venues (Bistro, Ramen; Purple Pandesal, Jade Whisk, Halo-Halo Haus, Kain Tayo on the `shops/food/real/` kit); cook-off, boba, ramen, halo-halo panels | `shops/food/FoodRoom.tsx`     |
| `activities/forest/`          | Larkspur Forest Trail (hikers)                                                                                                                                                                             | `activities/Forest.tsx`       |
| `activities/galleria/`        | Starlight Galleria mall (NPCs)                                                                                                                                                                             | `activities/Galleria.tsx`     |
| `activities/gallery/`         | Gallery 44: painting game                                                                                                                                                                                  | `activities/Gallery.tsx`      |
| `activities/garden/`          | Suburbia Community Garden                                                                                                                                                                                  | `activities/Garden.tsx`       |
| `activities/gridiron/`        | Gridiron football: field goals                                                                                                                                                                             | `activities/Gridiron.tsx`     |
| `activities/gym/`             | Gym: gymnastics routine                                                                                                                                                                                    | `activities/Gym.tsx`          |
| `activities/haunted/`         | Haunted House and its escape room                                                                                                                                                                          | `activities/HauntedHouse.tsx` |
| `activities/icerink/`         | Ice Rink: show and curling                                                                                                                                                                                 | `activities/IceRink.tsx`      |
| `activities/kamayan/`         | Lechon and Kamayan Hall (NPCs, stove)                                                                                                                                                                      | `activities/KamayanHall.tsx`  |
| `nightlife/karaoke/`          | Karaoke Loft: stage and lyrics                                                                                                                                                                             | `nightlife/Karaoke.tsx`       |
| `nightlife/lanoche/`          | La Noche Latin club (NPCs)                                                                                                                                                                                 | `nightlife/LaNoche.tsx`       |
| `activities/lasertag/`        | Photon Zone laser tag; also drives Paintball                                                                                                                                                               | `activities/LaserTag.tsx`     |
| `water/marina/`               | Marina: fishing and jet skis                                                                                                                                                                               | `water/Marina.tsx`            |
| `water/minigolf/`             | Mini Golf course                                                                                                                                                                                           | `water/MiniGolf.tsx`          |
| `activities/museum/`          | Museo ng Little Manila exhibits and tour                                                                                                                                                                   | `activities/Museum.tsx`       |
| `water/ocean/`                | Open Water, Reef Dive and Mermaid Cove sea pieces: dive panel, reef props, sea life                                                                                                                        | `water/OpenWater.tsx`         |
| `nightlife/orbit/`            | Orbit 9 space-station club (NPCs)                                                                                                                                                                          | `nightlife/Orbit.tsx`         |
| `shops/patisserie/`           | Sucre patisserie: macaron tower game                                                                                                                                                                       | `shops/Patisserie.tsx`        |
| `activities/plaza/`           | The Plaza, the starting square: street, storefronts, palms, amusement gate                                                                                                                                 | `activities/Plaza.tsx`        |
| `activities/pottery/`         | Clay Day pottery studio                                                                                                                                                                                    | `activities/Pottery.tsx`      |
| `nightlife/pulse/`            | Pulse, the main dance club: floor, set, dance-off                                                                                                                                                          | `nightlife/Pulse.tsx`         |
| `activities/range/`           | Driving Range                                                                                                                                                                                              | `activities/DrivingRange.tsx` |
| `nightlife/rooftop/`          | Rooftop Bar (NPCs)                                                                                                                                                                                         | `nightlife/RooftopBar.tsx`    |
| `shops/salon/`                | Blowout Bar salon: nail game                                                                                                                                                                               | `shops/Salon.tsx`             |
| `activities/skatepark/`       | Skatepark: runs and bails                                                                                                                                                                                  | `activities/Skatepark.tsx`    |
| `activities/speedway/`        | Speedway tracks, bumper cars, cars, crowd and HUD                                                                                                                                                          | `activities/Speedway.tsx`     |
| `activities/stadium/`         | Seaside Stadium: penalty shootout                                                                                                                                                                          | `activities/Stadium.tsx`      |
| `activities/studio/`          | Loft Studios music room                                                                                                                                                                                    | `activities/Studio.tsx`       |
| `shops/sugarrush/`            | Sugar Rush Y2K pop club (NPCs)                                                                                                                                                                             | `shops/SugarRush.tsx`         |
| `water/surf/`                 | Swell Surf Co. wave riding                                                                                                                                                                                 | `water/SurfShack.tsx`         |
| `shops/sushi/`                | Belt Sushi Yard: conveyor and order panel                                                                                                                                                                  | `shops/sushi/SushiBar.tsx`    |
| `nightlife/velvet/`           | The Velvet Room, the starting lounge                                                                                                                                                                       | `nightlife/VelvetRoom.tsx`    |
| `nightlife/violethour/`       | The Violet Hour neighborhood bar                                                                                                                                                                           | `nightlife/VioletHour.tsx`    |
| `nightlife/warehouse/`        | Bassline techno warehouse (NPCs)                                                                                                                                                                           | `nightlife/Warehouse.tsx`     |
| `water/waterpark/`            | Water Park: pool, slides, diving, water guns                                                                                                                                                               | `water/WaterPark.tsx`         |
| `activities/zoo/`             | The Daydaze Zoo: feeding, pet and safari panels                                                                                                                                                            | `activities/Zoo.tsx`          |
| [`shared/`](shared/README.md) | The shared room kit (floor, batching, neon, NPCs, props); `shared/game3d/` is the in-world game kit                                                                                                        | none                          |

Under `shops/food/`, `real/` is the storefront shell and kit of the Filipino and
second-wave venues, and `shops/food/wave3/` is the big-lot cousin (`shops/food/wave3/Hall.tsx` takes its
own floor bounds and ceiling height) with the signs and model set that
`activities/KamayanHall.tsx`, `shops/EspressoLab.tsx`, `shops/SkateDiner.tsx` and `nightlife/Lune.tsx` share.

## Standalone room files

Room scenes with no subfolder of their own (now placed in their domain folder), and the weekly-night helpers.

| File                           | What it does                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------ |
| `home/Apartment.tsx`           | A player's apartment: shell plus the furniture, art and pottery they placed                      |
| `shops/Dealership.tsx`         | Daydaze Motors showroom with cars on LED turntables                                              |
| `activities/DriveIn.tsx`       | Starlite Drive-In lot with a canvas-drawn screen                                                 |
| `nightlife/GreenHaze.tsx`      | Green Haze, the 18+ weed and shroom lounge                                                       |
| `activities/HotelRooftop.tsx`  | Marquise Rooftop: infinity pool, hot tub, cabanas                                                |
| `nightlife/JazzClub.tsx`       | Midnight Horn jazz club with a four-piece band                                                   |
| `civic/Jail.tsx`               | City Jail, Block C (visual only; sentence timing is elsewhere)                                   |
| `nightlife/Lune.tsx`           | Lune Tasting Room, a candlelit date spot                                                         |
| `shops/Market.tsx`             | Skyline Supply grocery                                                                           |
| `activities/Paintball.tsx`     | Splat City paintball, reusing the laser tag `Rivals` and `Beams`                                 |
| `activities/Parlor.tsx`        | The Parlor salon-style room with a talking NPC                                                   |
| `water/ReefDive.tsx`           | Reef Dive: an underwater reef and wreck with air that runs down (uses the `water/ocean/` pieces) |
| `activities/RollerRink.tsx`    | Roller Rink: LED floor, mirror ball, skate rental                                                |
| `shops/SkateDiner.tsx`         | Skate-Up Drive-In Diner                                                                          |
| `water/Yacht.tsx`              | The Starlight yacht party cruising Starboard Bay                                                 |
| `shops/ThriftTemple.tsx`       | Thrift Temple vintage store in an old church hall                                                |
| `nightlife/TikiBar.tsx`        | Coconut Grove tiki bar on Beachside                                                              |
| `shops/VideoStore.tsx`         | Rewind Video store                                                                               |
| `shops/VinylVault.tsx`         | Vinyl Vault record shop                                                                          |
| `shops/Bookshop.tsx`           | Dog-Ear Books                                                                                    |
| `nightlife/NightDecor.tsx`     | What a weekly night does to its room: light color and decor in the air                           |
| `nightlife/NightSignature.tsx` | The one strong visual each weekly night carries (grade, blacklight and so on)                    |
| `nightlife/useNight.ts`        | The weekly night on in a room right now, worked out as the room draws                            |
| `activities/StarDome.tsx`      | The stargazing night's star dome behind the buildings                                            |

## Notes

- Drinks and 18+ venues (`nightlife/GreenHaze.tsx`, `nightlife/RooftopBar.tsx`, `nightlife/VioletHour.tsx`) go through the buzz and age rules in `src/game/core/age.ts` and `../adult.ts`; this folder does not decide who may enter.
- Low-tier budget: batch static geometry per material (`shared/batch.ts`), instance repeats and allocate nothing in `useFrame`.
