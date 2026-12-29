# src/game/core

Pure, acyclic kernel helpers shared across `src/game/`: types, math, timing,
colors, age gating, credits, surfaces, camera zoom, input mapping, solids,
NPC body collision, and seat approaches. No module here imports from any
sibling domain folder, React, or three.js; unit tests sit beside each module
as `*.test.ts`.

## Modules

| File              | What it does                                                                         |
| ----------------- | ------------------------------------------------------------------------------------ |
| `age.ts`          | The 13+ ("teen") and 18+ ("adult") content tiers; `allows`, `byTier`, `mayEnter`.    |
| `areaTypes.ts`    | `WalkArea` (surfaces, blockers, portals, routes) and `BODY_RADIUS`.                  |
| `cameraZoom.ts`   | Zoom about the doll, portrait lens and swing, wall pull-back, follow shots.          |
| `clock.ts`        | Shared wall clock synced to the server, plus held and shifted event clocks.          |
| `color.ts`        | `isColor`: validates `#rrggbb` values from storage or the network.                   |
| `credits.ts`      | Every third-party asset credit (a test checks it against `docs/assets.md`).          |
| `exposure.ts`     | Auto-exposure curve and eye-adaptation speed for the Realistic tier.                 |
| `input.ts`        | Keyboard codes to a unit move vector; sprint and jump keys.                          |
| `npcBodies.ts`    | Person-shaped cylinders, swept collision against them, and the broad-phase grid.     |
| `roomTypes.ts`    | `ROOM_IDS`, `RoomId`, `RoomDefinition`, `Portal`, `Spawn`, `isRoomId`, `SOLO_ROOMS`. |
| `seatApproach.ts` | Picks an open floor spot to walk up to a seat from, and a clear-line check.          |
| `solids.ts`       | 3D solid volumes: grid query, push-out, support height, climbing, auto-sit, unstick. |
| `starfield.ts`    | The stargazing sky: deterministic stars, Milky Way band and shooting-star path.      |
| `surface.ts`      | Footstep surface for a room, matched by room id.                                     |
| `trackId.ts`      | The jukebox `TrackId` union, kept here so pure rules can name a track.               |
| `typed.ts`        | Narrowing helpers: `typedKeys`, `isOneOf`, `isRecord`, `must`, `vec2`.               |
| `walk.ts`         | `Vec2`, `WALK_SPEED`, point-in-polygon, clamping, stepping and yaw.                  |
