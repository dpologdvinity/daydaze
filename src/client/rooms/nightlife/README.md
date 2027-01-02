# Nightlife rooms

Scenes for Nightlife Row and the other bars and clubs. Each room is a React
Three Fiber component that arranges a merged Kit (the static shell, built in
the room's own subfolder), Poly Haven or Meshy models, NPCs and hotspots. Rules
and layouts live in [`src/game/venues/nightlife/`](../../../game/venues/nightlife/)
and `src/game/` (karaoke, minigames, dialogue); the files here only draw them.
Shared pieces (floor, portal pads, beams, LED floor, bottles, neon) come from
[`../shared/`](../shared/); the room's weekly night overlay comes from
[`src/game/events/`](../../../game/events/).

Rooms use meters and radians in the room's own frame: +x is east, +z is south
(toward the camera, which keeps the south side open), and a yaw of 0 faces
south.

## Age gating

The game is 13+. Green Haze is the only room in `ADULT_ROOMS`
([`src/game/core/age.ts`](../../../game/core/age.ts)); its door stays shut below
the 18+ tier (the client flag is `ADULT_OK` in
[`src/client/adult.ts`](../../adult.ts)). Every bartender's tap calls
`drink()` ([`../../effects/drunk.ts`](../../effects/drunk.ts)), which serves a
mocktail below the 18+ tier and only absorbs alcohol on 18+ servers; the
bottle labels (`../shared/Bottles.tsx`) read as syrups and sodas at 13+. The
chalkboard menus drawn into some builds are not tier-aware.

## Rooms

- `Pulse.tsx`: main dance club (LED floor, mirror ball, dance-off).
- `VelvetRoom.tsx`: hotel-style starting lounge.
- `VioletHour.tsx`: cocktail room with a small dance floor.
- `LaNoche.tsx`: Latin club with a band stage.
- `Orbit.tsx`: space-station club.
- `Warehouse.tsx`: Bassline techno warehouse, with the rotating after-hours deck lighting.
- `Karaoke.tsx`: Koreatown-style singing room.
- `ArcadeBar.tsx`: Player 2 arcade bar with playable cabinets.
- `BackRoom.tsx`: hidden speakeasy; the optional rear-court lantern entrance opens nightly with amber or violet lighting.
- `JazzClub.tsx`: Midnight Horn basement-style jazz club.
- `RooftopBar.tsx`: Skylark rooftop bar.
- `TikiBar.tsx`: Coconut Grove tiki bar.
- `WineBar.tsx`: Cellar 214 wine bar.
- `Lune.tsx`: Lune tasting room (built on the shared food `Hall`).
- `GreenHaze.tsx`: 18+ lounge.

## Weekly nights

- `useNight.ts`: hook returning the night on in a room right now.
- `NightDecor.tsx`: per-night decor (confetti, glow sticks, lanterns, beams,
  bunting, stars).
- `NightSignature.tsx`: per-night signature look (`NightGrade`, lasers,
  confetti cannons).

## Subfolders

Each room has a lowercase folder with its `build.ts` Kit, NPCs and decor:

- [`pulse/`](pulse/), [`velvet/`](velvet/), [`violethour/`](violethour/),
  [`lanoche/`](lanoche/), [`orbit/`](orbit/), [`warehouse/`](warehouse/),
  [`karaoke/`](karaoke/), [`arcadebar/`](arcadebar/), [`backroom/`](backroom/),
  [`jazz/`](jazz/), [`rooftop/`](rooftop/), [`tikibar/`](tikibar/),
  [`winebar/`](winebar/), [`greenhaze/`](greenhaze/).
- [`cellar/`](cellar/): the Cellar 214 wine-pouring minigame (state and
  overlay), not a room of its own.
- Lune has no subfolder: its Kit is built inside `Lune.tsx`.
