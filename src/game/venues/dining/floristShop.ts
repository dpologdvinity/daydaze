// Petal & Stem, the florist on Park Avenue: a bright greenhouse-style shop with
// a bucket of each stem along the side walls, a wrapping counter at the back and
// Willa behind it. One layout, shared by the room's floor and blockers
// (rooms.ts) and the client's scene.
import type { Vec2 } from "../../core/walk.ts";
import type { Stem } from "./florist.ts";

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
export const BOUNDS = { x0: -5, x1: 5, z0: -5, z1: 5 } as const;
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 3.6];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 4.6];
/** The street door on Park Avenue's south side, and where you stand outside. */
export const FLORIST_DOOR = {
  position: [290, -244.6] as const,
  landing: [290, -248.6] as const,
};

/** The wrapping counter along the back wall, and the florist behind it. */
export const COUNTER = { x0: -2.4, x1: 2.4, z0: -3.9, z1: -3.1 } as const;
/** Where Willa stands (room-local meters). */
export const CLERK: Vec2 = [0, -4.5];
/** Where the bouquet in progress stands, on the counter. */
export const BOUQUET_SPOT: Vec2 = [0, -3.5];
/** Height of the counter top above the floor (meters). */
export const COUNTER_TOP = 1;

/**
 * The Meshy Night-Bloom Fan: a free-standing botanical fan, 2.4 m wide, 1.64 m
 * tall and 0.22 m deep, its pivot the middle of its base. Half size, it stands
 * on the counter top behind the bouquet, between the cuttings and the kraft
 * spindle. The counter is solid, so the fan needs no blocker of its own.
 */
export const FAN: {
  at: Vec2;
  width: number;
  depth: number;
  height: number;
} = { at: [1.0, -3.74], width: 1.2, depth: 0.11, height: 0.82 };

/** A bucket of each stem: four down the west wall, four down the east wall. */
export const BUCKETS: readonly { stem: Stem; at: Vec2 }[] = [
  { stem: "rose", at: [-4.1, -2.4] },
  { stem: "tulip", at: [-4.1, -0.6] },
  { stem: "sunflower", at: [-4.1, 1.2] },
  { stem: "peony", at: [-4.1, 3] },
  { stem: "lily", at: [4.1, -2.4] },
  { stem: "daisy", at: [4.1, -0.6] },
  { stem: "babys-breath", at: [4.1, 1.2] },
  { stem: "eucalyptus", at: [4.1, 3] },
];

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  box(COUNTER.x0, COUNTER.z0, COUNTER.x1, COUNTER.z1),
  // the wall behind the counter, so nobody squeezes past the florist
  box(COUNTER.x0, BOUNDS.z0, COUNTER.x1, -4.2),
  // the two glass-door coolers along the back wall
  box(BOUNDS.x0, BOUNDS.z0, -2.7, -4.35),
  box(2.7, BOUNDS.z0, BOUNDS.x1, -4.35),
  // each bucket blocks a 1.1 m square around its center
  ...BUCKETS.map(({ at: [x, z] }) =>
    box(x - 0.55, z - 0.55, x + 0.55, z + 0.55),
  ),
];
