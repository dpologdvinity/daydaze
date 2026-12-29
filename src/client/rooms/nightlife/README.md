# Nightlife rooms

Scenes for Nightlife Row and the other bars and clubs: each room is a React
Three Fiber component that arranges a merged Kit (the static shell, built in
the room's own subfolder), Poly Haven or Meshy models, NPCs and hotspots. Rules
and layouts live in `src/game/venues/nightlife/` and `src/game/`; the files here
only draw them. Shared pieces (floor, portal pads, beams, LED floor) come from
`../shared/`; the room's weekly night overlay comes from `src/game/events/`.

Several rooms (Green Haze, Violet Hour, bars that pour drinks) are 18+ and stay
behind `ADULT_OK` (`src/client/adult.ts`).

## Rooms

- `Pulse.tsx`: main dance club (LED floor, mirror ball, dance-off).
- `VelvetRoom.tsx`: hotel-style starting lounge.
- `VioletHour.tsx`: cocktail room with a small dance floor.
- `LaNoche.tsx`: Latin club with a band stage.
- `Orbit.tsx`: space-station club.
- `Warehouse.tsx`: Bassline techno warehouse.
- `Karaoke.tsx`: Koreatown-style singing room.
- `ArcadeBar.tsx`: Player 2 arcade bar with playable cabinets.
- `BackRoom.tsx`: hidden speakeasy.
- `JazzClub.tsx`: Midnight Horn basement jazz club.
- `RooftopBar.tsx`: Skylark rooftop bar.
- `TikiBar.tsx`: Coconut Grove tiki bar.
- `WineBar.tsx`: Cellar 214 wine bar.
- `Lune.tsx`: Lune tasting room.
- `GreenHaze.tsx`: 18+ lounge.

## Weekly nights

- `useNight.ts`: hook returning the night on in a room right now.
- `NightDecor.tsx`: per-night decor (confetti, glow sticks, lanterns).
- `NightSignature.tsx`: per-night signature look (grade, lasers, cannons).

## Subfolders

Each room has a lowercase folder (`pulse/`, `velvet/`, ...) with its layout,
`build.ts` Kit, NPCs and decor. Those are documented by their own owners.
