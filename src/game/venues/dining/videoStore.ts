// Rewind Video on Maple Drive in Suburbia: a '90s rental store of tape
// shelves, a new-releases wall, a TV playing at the counter, a popcorn
// machine and the return slot. Throwback Trivia waits at the counter. One
// layout, shared by the room's floor and blockers (rooms.ts), its hotspot
// and the client's scene.
import type { Vec2 } from "../../core/walk.ts";

/** Rectangle as a four-corner polygon ([x, z] meters, room-local). */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** The room's walkable extent in room-local meters (x east, z south). */
export const BOUNDS = { x0: -8, x1: 8, z0: -6, z1: 6 } as const;
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 4.6];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 5.6];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const REWIND_DOOR = {
  position: [-216, -265.2] as const,
  landing: [-216, -262.5] as const,
};

/** Tape shelves, double-sided, running north-south. */
export const SHELVES: readonly { x: number; z0: number; z1: number }[] = [
  { x: -5, z0: -4.4, z1: 1.4 },
  { x: -2, z0: -4.4, z1: 1.4 },
  { x: 1, z0: -4.4, z1: 1.4 },
];
/** The rental counter, and the clerk behind it (room-local meters). */
export const COUNTER = { x0: 3.8, x1: 7.2, z0: -0.4, z1: 0.6 } as const;
export const CLERK: Vec2 = [5.5, -0.9];
/** Where you stand to play Throwback Trivia at the counter. */
export const TRIVIA_SPOT: Vec2 = [5.5, 1.5];

/** Wall shelving: along the back wall and down the west wall, WALL_SHELF
 * (0.4 m) deep. The back shelf runs from the west wall to x = BACK_SHELF_END
 * and the west shelf from the back wall to z = WEST_SHELF_END, leaving the
 * rest of each wall clear. */
export const WALL_SHELF = 0.4;
export const BACK_SHELF_END = 3.4;
export const WEST_SHELF_END = 4.6;

/**
 * The Meshy Laserdisc Crescent: a curved display tower, 1.04 m wide, 1.6 m
 * tall and 0.46 m deep, its pivot the middle of its base. Scaled 1.2, it caps
 * the south end of the middle-left gondola, facing the door.
 */
export const MOON_DISPLAY: { at: Vec2; scale: number } = {
  at: [-2, 1.95],
  scale: 1.2,
};

/** The display's footprint: an oval 1.0 m by 0.45 m in the model (a 12-sided hull). */
export const MOON_DISPLAY_BLOCKERS: readonly (readonly Vec2[])[] = (() => {
  const {
    at: [x, z],
    scale: s,
  } = MOON_DISPLAY;
  return [
    Array.from({ length: 12 }, (_, i): Vec2 => {
      const a = (i / 12) * 2 * Math.PI;
      return [x + Math.cos(a) * 0.5 * s, z + Math.sin(a) * 0.225 * s];
    }),
  ];
})();

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  // each tape shelf is 0.9 m wide across x
  ...SHELVES.map((s) => box(s.x - 0.45, s.z0, s.x + 0.45, s.z1)),
  box(COUNTER.x0, COUNTER.z0, COUNTER.x1, COUNTER.z1),
  box(BOUNDS.x0, BOUNDS.z0, BACK_SHELF_END, BOUNDS.z0 + WALL_SHELF),
  box(BOUNDS.x0, BOUNDS.z0, BOUNDS.x0 + WALL_SHELF, WEST_SHELF_END),
  ...MOON_DISPLAY_BLOCKERS,
];
