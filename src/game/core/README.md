# src/game/core

Pure, acyclic kernel helpers shared across `src/game/`: types, math, timing,
colors, age gating, credits, surfaces, camera zoom, input mapping, solids,
NPC body collision, and seat approaches. No module here imports from any
sibling domain folder, React, or three.js; unit tests sit beside each module
as `*.test.ts`.

## Modules

- **Foundation & math:** `clock`, `color`, `exposure`, `starfield`, `trackId`,
  `typed`, `walk`
- **Gating & attribution:** `age`, `credits`
- **Spaces, motion & input:** `areaTypes`, `cameraZoom`, `input`, `npcBodies`,
  `roomTypes`, `seatApproach`, `solids`, `surface`
