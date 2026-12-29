// The Skate-Up Drive-In Diner in Suburbia: a fifties diner where the
// servers glide between the tables on roller skates. A counter with stools
// along the back wall, booths down the west side, the jukebox in the east
// corner and the skaters' loop through the middle. Its door and spawn are
// the food interiors' (food/interiors.ts), like Kamayan Hall's.
import type { Vec2 } from "../../core/walk.ts";
import { vec2 } from "../../core/typed.ts";

/** The room's walkable extent in room-local meters (x east, z south). */
export const FLOOR_BOUNDS = { x0: -7, x1: 7, z0: -6, z1: 5.6 } as const;

/** The counter along the back wall, and its stools in front. */
export const COUNTER = { x0: -5, x1: 3, z0: -5.6, z1: -4.8 } as const;
/** Eight stools 0.95 m apart in front of the counter (room-local meters). */
export const STOOLS: readonly Vec2[] = Array.from(
  { length: 8 },
  (_, i): Vec2 => [-4 + i * 0.95, -4.05],
);
/** Booth tables down the west wall, a bench each side of each. */
export const BOOTHS: readonly Vec2[] = [
  [-5.6, -1.6],
  [-5.6, 1.6],
];
/** Two seats per booth, one on each bench (z +/- 0.85 m), `facing` the table. */
export const BOOTH_SEATS: readonly { at: Vec2; facing: Vec2 }[] =
  BOOTHS.flatMap(([x, z]) =>
    [-1, 1].map((side) => ({
      at: vec2(x, z + side * 0.85),
      facing: vec2(x, z),
    })),
  );
/** The jukebox in the east corner. */
export const JUKEBOX: Vec2 = [6.3, -5.2];
/** The cook at the counter's pass, where you order. */
export const COOK: Vec2 = [-0.5, -5.9];
/** The servers' skating loop: an ellipse centered on (x, z) with radii
 * rx along x and rz along z (room-local meters). */
export const LOOP = { x: 1.6, z: -0.6, rx: 3, rz: 1.8 } as const;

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
  // booths and jukebox block a small box around each center
  box(COUNTER.x0, COUNTER.z0, COUNTER.x1, COUNTER.z1),
  ...BOOTHS.map(([x, z]) => box(x - 0.55, z - 0.4, x + 0.55, z + 0.4)),
  box(
    JUKEBOX[0] - 0.45,
    JUKEBOX[1] - 0.35,
    JUKEBOX[0] + 0.45,
    JUKEBOX[1] + 0.35,
  ),
];
