// Green Haze, the 18+ lounge in the warehouse on Gallery Row's south side:
// low velvet couches round a coffee table, a glass counter where the
// budtender serves joints, edibles and shroom tea, and a wall of plants
// under grow lights. 18+ only: see age.ts. One layout, shared by the room's
// floor and blockers (rooms.ts) and the client's scene.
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
export const BOUNDS = { x0: -7, x1: 7, z0: -6, z1: 6 } as const;
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 4.6];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 5.6];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const GREEN_HAZE_DOOR = {
  position: [156, -245.5] as const,
  landing: [156, -249.5] as const,
};

/** The glass counter along the back wall, and the budtender behind it. */
export const COUNTER = { x0: -3.5, x1: 3.5, z0: -4.6, z1: -3.8 } as const;
export const BUDTENDER: Vec2 = [0.6, -5.1];

/** Two couch nooks, each an L of couches round a low table: the table's center
 * (room-local meters) and the yaw (radians) the couches face. */
export const NOOKS: readonly { table: Vec2; yaw: number }[] = [
  { table: [-4.4, 0.6], yaw: Math.PI / 2 },
  { table: [4.4, 0.6], yaw: -Math.PI / 2 },
];

/**
 * The couch seats, four to a nook (two on the back couch, two on the front
 * one), each facing its table. Sage lounges on the one marked `taken`, so
 * the player is never offered it.
 */
export type CouchSeat = {
  id: string;
  at: Vec2;
  facing: Vec2;
  taken?: true;
};
export const COUCH_SEATS: readonly CouchSeat[] = NOOKS.flatMap(
  ({ table: [tx, tz] }, n) => {
    const side = tx < 0 ? -1 : 1;
    const row = (
      id: string,
      x: number,
      z: number,
      taken = false,
    ): CouchSeat => ({
      id: `green-haze-nook${n}-${id}`,
      at: [x, z],
      facing: [tx, tz],
      ...(taken && { taken: true }),
    });
    return [
      row("back-a", tx + side * 1.4, tz - 0.7),
      // nook 0's back-b is Sage's
      row("back-b", tx + side * 1.4, tz + 0.7, n === 0),
      row("front-a", tx + side * 0.2 - 0.5, tz - 1.5),
      row("front-b", tx + side * 0.2 + 0.5, tz - 1.5),
    ];
  },
);

/** The grow wall down the west side, behind glass. */
export const GROW = { x0: -7, x1: -6.2, z0: -5, z1: -1.6 } as const;

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** Two locked wall cabinets on the back wall, a 1.2 by 0.55 footprint each. */
export const WALL_CASES: readonly Vec2[] = [
  [-5.2, BOUNDS.z0 + 0.275],
  [5.2, BOUNDS.z0 + 0.275],
];
/** Potted plants in the front corners. */
export const PLANTERS: readonly Vec2[] = [
  [-6.3, 5.2],
  [6.3, 5.2],
];

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  box(COUNTER.x0, COUNTER.z0, COUNTER.x1, COUNTER.z1),
  ...WALL_CASES.map(([x, z]) => box(x - 0.6, z - 0.275, x + 0.6, z + 0.275)),
  ...PLANTERS.map(([x, z]) => box(x - 0.3, z - 0.3, x + 0.3, z + 0.3)),
  box(GROW.x0, GROW.z0, GROW.x1, GROW.z1),
  ...NOOKS.map(({ table: [x, z] }) => box(x - 0.6, z - 0.6, x + 0.6, z + 0.6)),
];
