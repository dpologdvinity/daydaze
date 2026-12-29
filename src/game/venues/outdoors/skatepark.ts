// Concrete Wave: an open-air skatepark behind a gate on Beachside's west
// boulevard. The half-pipe (skate.ts) along the north, a bowl in the west, a
// funbox with rails in the east, bleachers to the south. One layout, shared
// by the room's floor and blockers (rooms.ts), its seats and the client.
import { HALF_WIDTH, LIP_Y } from "../../minigames/skate.ts";
import type { Vec2 } from "../../core/walk.ts";

/** The room's walkable extent in room-local meters (x east, z south). */
export const FLOOR_BOUNDS = { x0: -14, x1: 14, z0: -9.5, z1: 9 } as const;
/** The half-pipe's middle on the ground, and how deep it runs (z). */
export const PIPE = { x: 0, z: -5.6, depth: 6 } as const;
/** The room position of pipe-space x (across the pipe) on its middle line. */
export function pipeToRoom(x: number): Vec2 {
  return [PIPE.x + x, PIPE.z];
}
/** Where the Tangerine Halfpipe trophy stands: on the east deck's top, at its
 * south end (`y` is the deck's height). The deck is inside the half-pipe's
 * blocker below, so the trophy needs none of its own; the drop-in ladder is on
 * the west deck. */
export const TROPHY_SPOT = {
  x: PIPE.x + HALF_WIDTH + 0.6,
  y: LIP_Y,
  z: PIPE.z + PIPE.depth / 2 - 0.7,
} as const;
/** Where you stand to drop in: the west deck's ladder. */
export const DROP_IN: Vec2 = [
  PIPE.x - HALF_WIDTH - 1,
  PIPE.z + PIPE.depth / 2 + 0.8,
];
/** The bowl's center and radius (meters); blocked as a 10-sided polygon. */
export const BOWL = { x: -9, z: 3, r: 3.2 } as const;
/** The funbox with rails (a box, room-local meters). */
export const FUNBOX = { x0: 6, x1: 11, z0: 0.6, z1: 4.4 } as const;
/** Bleachers along the south, facing the pipe. */
export const BLEACHER_Z = 7.4;
/** Five seats, 1.2 m apart. */
export const BLEACHER_SEATS: readonly Vec2[] = [-2, -1, 0, 1, 2].map(
  (x): Vec2 => [x * 1.2, BLEACHER_Z],
);

/** The quarter pipe against the north wall, the five-step stair set below it
 * on the east side, two low ledges (grind boxes) and two benches. */
export const QUARTER = { x0: 7.4, x1: 13.4, z0: -9, z1: -7 } as const;
export const STAIRS = { x0: 8.4, x1: 13.4, z0: -5.4, z1: -3.8 } as const;
/** Low grind ledges (boxes, room-local meters). */
export const LEDGES = [
  { x0: -4.2, x1: -1.6, z0: 1, z1: 1.6 },
  { x0: 1.4, x1: 4, z0: -1.2, z1: -0.6 },
] as const;
/** Two benches against the side walls. */
export const BENCHES = [
  { x0: -13.8, x1: -13.2, z0: 5.4, z1: 7 },
  { x0: 13.2, x1: 13.8, z0: 6.4, z1: 8 },
] as const;

/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [6.2, 8.6];
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 5.6];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const SKATEPARK_DOOR = {
  position: [-371, 244.4] as const,
  landing: [-371, 247.6] as const,
};

/** Rectangle as a four-corner polygon ([x, z] meters, room-local). */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  FLOOR_BOUNDS.x0,
  FLOOR_BOUNDS.z0,
  FLOOR_BOUNDS.x1,
  FLOOR_BOUNDS.z1,
);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  // the half-pipe and its decks
  box(
    PIPE.x - HALF_WIDTH - 1.2,
    PIPE.z - PIPE.depth / 2,
    PIPE.x + HALF_WIDTH + 1.2,
    PIPE.z + PIPE.depth / 2,
  ),
  Array.from({ length: 10 }, (_, i): Vec2 => {
    const a = (i / 10) * Math.PI * 2;
    return [BOWL.x + Math.sin(a) * BOWL.r, BOWL.z + Math.cos(a) * BOWL.r];
  }),
  box(FUNBOX.x0, FUNBOX.z0, FUNBOX.x1, FUNBOX.z1),
  ...[QUARTER, STAIRS, ...LEDGES, ...BENCHES].map((f) =>
    box(f.x0, f.z0, f.x1, f.z1),
  ),
  // the bleachers' back rows
  box(-3.4, BLEACHER_Z + 0.2, 3.4, FLOOR_BOUNDS.z1 - 1.1),
];
