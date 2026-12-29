// Thrift Temple on Gallery Row: a vintage store in an old church hall.
// Rails of secondhand clothes down the nave, a dye bar of vintage colors,
// the find of the day on a pedestal under the rose window, fitting rooms
// behind velvet curtains and a clerk at the old pulpit of a counter. One
// layout, shared by the room's floor and blockers (rooms.ts) and the
// client's scene.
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
export const BOUNDS = { x0: -8, x1: 8, z0: -8, z1: 7 } as const;
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 5.6];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 6.6];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const THRIFT_DOOR = {
  position: [-96, -245.5] as const,
  landing: [-96, -249.5] as const,
};

/** Clothes rails down both sides of the nave, end-on to the aisle. */
export const RAILS: readonly { x: number; z: number }[] = [
  -3.6, -0.4, 2.8,
].flatMap((z) => [
  { x: -5, z },
  { x: 5, z },
]);
/** Each rail's length along x (meters); its blocker is 0.7 m deep. */
export const RAIL_LENGTH = 2.4;
/** The find of the day on its pedestal, under the rose window. */
export const PEDESTAL: Vec2 = [0, -6];
/** The counter in the west apse and the clerk behind it. */
export const COUNTER = { x0: -7, x1: -6, z0: -7.6, z1: -5 } as const;
export const CLERK: Vec2 = [-7.5, -6.3];
/** Two fitting rooms in the east apse. */
export const FITTING = { x0: 6, x1: 8, z0: -7.8, z1: -4.6 } as const;

/** Round racks in the nave, between the long rails (centers in room-local meters). */
export const ROUND_RACKS: readonly { x: number; z: number }[] = [
  { x: -2.2, z: -2 },
  { x: 2.2, z: -2 },
  { x: -2.2, z: 1.4 },
  { x: 2.2, z: 1.4 },
  { x: -2.4, z: -4.8 },
  { x: 2.4, z: -4.8 },
  { x: -3.6, z: 4.6 },
  { x: 3.6, z: 4.6 },
];
/** A round rack's radius in meters (its blocker is the bounding square). */
export const ROUND_RACK_RADIUS = 0.55;
/** Wall shelving on the west wall (shoes, hats and bags, housewares): its
 * depth (meters), and the z span it covers. */
export const WALL_SHELF = 0.4;
export const WEST_SHELF = { z0: -4.4, z1: 6.4 } as const;
/** The furniture row down the east wall: sofas, cabinets and chairs. `x`, `z`
 * is the center; `w` runs along the wall (z) and `d` out from it (x), meters. */
export const FURNITURE: readonly {
  kind: "sofa" | "cabinet" | "chair" | "suitcases" | "antique";
  x: number;
  z: number;
  w: number;
  d: number;
}[] = [
  { kind: "antique", x: 7.3, z: -4.05, w: 0.6, d: 0.6 },
  { kind: "sofa", x: 7.35, z: -2.6, w: 2, d: 0.9 },
  { kind: "cabinet", x: 7.45, z: -0.8, w: 0.9, d: 0.6 },
  { kind: "sofa", x: 7.35, z: 1.1, w: 2, d: 0.9 },
  { kind: "chair", x: 7.3, z: 2.9, w: 0.8, d: 0.8 },
  { kind: "cabinet", x: 7.45, z: 4.1, w: 0.9, d: 0.6 },
  { kind: "suitcases", x: 7.3, z: 5.4, w: 0.8, d: 0.6 },
];

/**
 * The Meshy Orchid Rail on the back wall's east half, under the neon sign: two
 * brass posts on base plates with a bar between them. The model's pivot is the
 * middle of its base; it is 1.53 m wide, 1.8 m tall and 0.81 m deep, with a
 * plate 0.15 m wide at each end (0.6 to 0.75 m out) and a 0.2 m bar. Scaled
 * 1.2 to read as a boutique fixture in a nave this size.
 */
export const ORCHID_RAIL: { at: Vec2; scale: number } = {
  at: [3.6, -7.3],
  scale: 1.2,
};

/** The rail's blockers: both base plates, and the bar the shoppers can't duck under. */
export const ORCHID_RAIL_BLOCKERS: readonly (readonly Vec2[])[] = (() => {
  const {
    at: [x, z],
    scale: s,
  } = ORCHID_RAIL;
  return [
    box(x - 0.75 * s, z - 0.406 * s, x - 0.6 * s, z + 0.406 * s),
    box(x + 0.6 * s, z - 0.406 * s, x + 0.75 * s, z + 0.406 * s),
    box(x - 0.75 * s, z - 0.1 * s, x + 0.75 * s, z + 0.1 * s),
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
  ...RAILS.map(({ x, z }) =>
    box(x - RAIL_LENGTH / 2, z - 0.35, x + RAIL_LENGTH / 2, z + 0.35),
  ),
  box(
    PEDESTAL[0] - 0.7,
    PEDESTAL[1] - 0.7,
    PEDESTAL[0] + 0.7,
    PEDESTAL[1] + 0.7,
  ),
  box(COUNTER.x0, COUNTER.z0, COUNTER.x1, COUNTER.z1),
  box(FITTING.x0, FITTING.z0, FITTING.x1, FITTING.z1),
  ...ROUND_RACKS.map(({ x, z }) =>
    box(
      x - ROUND_RACK_RADIUS,
      z - ROUND_RACK_RADIUS,
      x + ROUND_RACK_RADIUS,
      z + ROUND_RACK_RADIUS,
    ),
  ),
  box(BOUNDS.x0, WEST_SHELF.z0, BOUNDS.x0 + WALL_SHELF, WEST_SHELF.z1),
  ...FURNITURE.map(({ x, z, w, d }) =>
    box(x - d / 2, z - w / 2, x + d / 2, z + w / 2),
  ),
  ...ORCHID_RAIL_BLOCKERS,
];
