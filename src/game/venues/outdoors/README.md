# src/game/venues/outdoors

Pure venue layout, creature, and activity modules for sports arenas, parks,
gardens, farm, zoo, museum, galleries, studios, and outdoor venues. No React or
three.js imports; unit tests sit beside each module as `*.test.ts`. Room
layouts share one shape: bounds, spawn and exit, a door in city coordinates,
furniture constants, a walkable `FLOOR` polygon and solid `BLOCKERS` polygons,
all in room-local meters (x east, z south), consumed by `rooms.ts` and the
client scenes.

## Modules

- Zoo and animals: `zoo` (habitats, loops, fences, dressing), `zooSounds`
  (calls by distance), `safari` (photo hunt), `feeding` (feeding-time order
  station), `creatures` (animal model kinds and sizes), `creature` (mood
  machine and turning), `pet` (adopted pet save and follower rules),
  `butterflies` (flocks over the park, forest and garden).
- Growing: `farm` (Sunny Acres crops, animals, layout), `garden` (community
  garden state and layout), `forest` (Larkspur trail, trees, creek, wildlife).
- Sports and play: `courtside` (tennis), `dome` (basketball), `stadium`
  (football), `gym`, `skatepark`, `rollerRink`, `bowlingAlley`, `driveIn`,
  `golfRange` (driving-range physics and scoring).
- Culture and shopping: `museum`, `gallery`, `artworks` (the paintings
  catalog), `studio` (instruments), `galleria` (mall), `kamayanHall`
  (Filipino restaurant).
