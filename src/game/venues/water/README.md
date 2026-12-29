# src/game/venues/water

Pure venue layout and tuning modules for boardwalk, marina, beach, cruise, and
water-park venues. No React or three.js imports; unit tests sit beside each
module as `*.test.ts`. Room layouts share one shape: bounds, spawn and exit, a
door in city coordinates, furniture constants, a walkable `FLOOR` polygon and
solid `BLOCKERS` polygons, all in room-local meters (x east, z south).

## Modules

- `amusementPark`: ride tuning, ride motion (tracks, turning rides, the
  ride-state machine and seat poses) and string-light spacing; `amusementParkDecor`
  holds the Meshy decor placements and their blockers.
- `boardwalkArcade`: Skee-Ball lanes, claw machine, pinball and prize counter.
- `lagoonLinks`: the mini-golf course layout (holes come from
  `minigames/minigolf.ts`).
- `marina`: Starboard Marina docks, yacht berths, bar and decor; `yacht` is the
  cruise route, timing and deck motion.
- `mermaidCove`: the sand, singing shells, rocks and mermaids' swim loops.
- `openWater`: the beach and sea (depth, wading and swimming, sea life).
- `surfShack`: the shack, board rack and the break for the surf minigame.
- `waterPark`: the wave pool, slide tower and the three slides' paths.
