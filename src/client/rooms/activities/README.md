# rooms/activities

Room scenes for places where the player does something: bowl, play tennis,
farm, hike, shop, work out. Each root file is one React Three Fiber room
component, mounted by the room switch in `src/client/rooms/`. Rules, scoring
and coordinates live in `src/game/` (`minigames/`, `venues/`, `events/`,
`driving/`); these files only draw the scene, animate it and feed the game
logic each frame.

Subfolders hold the pieces split out of the larger rooms: static fit-out
(`build.ts`/`shop.ts`, merged into one Kit to save draw calls), NPCs, HUD
panels and session stores. A folder is usually the room's name in lowercase
(`bowling/`, `farm/`); a few differ (`range/` is the Driving Range,
`stargazing/` the Star Dome night, `haunted/` and `hauntedhouse/` the Haunted
House). Each has its own README: [`museum/`](museum/README.md),
[`plaza/`](plaza/README.md), [`pottery/`](pottery/README.md) and
[`zoo/`](zoo/README.md) are four of them.

Rooms are drawn in room coordinates: +x is east and +z is south (most rooms
spawn the player near the south edge, so a sign on the back wall sits at the
room's minimum z). Inside the city a room stands placed and turned, so
anything that works in world space maps through the room group's world
matrix (see `Museum.tsx`' Guide).

## Key files

- `Bowling.tsx`, `Courtside.tsx`, `Dome.tsx`, `Gridiron.tsx`, `Gym.tsx`,
  `Catwalk.tsx`: sport and show rooms with a minigame session.
- `Farm.tsx`, `Garden.tsx`, `Forest.tsx`, `Zoo.tsx`: outdoor and nature rooms.
- `Galleria.tsx`, `Gallery.tsx`, `Museum.tsx`, `Studio.tsx`, `Parlor.tsx`,
  `Pottery.tsx`, `KamayanHall.tsx`: shops, galleries and workshops.
- `Skatepark.tsx`, `RollerRink.tsx`, `IceRink.tsx`, `Speedway.tsx`,
  `DrivingRange.tsx`, `Stadium.tsx`, `LaserTag.tsx`, `Paintball.tsx`,
  `BoxingGym.tsx`: more play spaces; `LaserTag.tsx` exports the Rivals and
  Beams that `Paintball.tsx` reuses.
- `DriveIn.tsx`, `HauntedHouse.tsx`, `HotelRooftop.tsx`, `Plaza.tsx`,
  `StarDome.tsx`: scene-setting venues and the star sky.
- `pinkSlipController.ts`: persists Speedway stakes and their settlement.

## Connections

Imports pure rules from `src/game/`, shared building blocks from the sibling
`rooms/` domain folders and `src/client/world/`, and HUD pieces from
`src/client/ui/`. Keep it thin: no game rules here.
