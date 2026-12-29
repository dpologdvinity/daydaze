// The Blowout Bar, a hair salon on Gallery Row, and Ink & Needle, the
// piercing parlor down the street. Each is one room: the salon's styling
// chairs face mirrors along the back wall, the parlor's piercing chair sits
// by its glass jewelry cases. One layout each, shared by the rooms' floors
// and blockers (rooms.ts), their seats and the client's scenes.
import type { Vec2 } from "../../core/walk.ts";
import { vec2 } from "../../core/typed.ts";

/** Rectangle as a four-corner polygon ([x, z] meters, room-local). */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** The Blowout Bar's layout: room-local meters (x east, z south), `door` in
 * city coordinates (`position` on the facade, `landing` outside). */
export const SALON = {
  bounds: { x0: -6, x1: 6, z0: -5, z1: 5 },
  spawn: vec2(0, 3.8),
  exit: vec2(0, 4.8),
  /** Eight styling stations 1.2 m apart in one row, a step out from the
   * mirrors on the back wall, the way a blow-dry bar packs them. */
  chairs: [-4.2, -3, -1.8, -0.6, 0.6, 1.8, 3, 4.2].map((x): Vec2 => [x, -3.2]),
  /** The stylist's spot at the west end of the row, where you book. */
  stylist: vec2(-5.3, -3.3),
  /** The reception desk by the door. */
  desk: { x0: 3, x1: 5.4, z0: 2.4, z1: 3.2 },
  door: { position: [-27, -266.4] as const, landing: [-27, -263] as const },
} as const;

/** Ink & Needle's layout, in the same coordinates as `SALON`. */
export const PARLOR = {
  bounds: { x0: -5, x1: 5, z0: -4, z1: 4 },
  spawn: vec2(0, 2.8),
  exit: vec2(0, 3.8),
  /** The piercing chair, reclined, against the back wall. */
  chair: vec2(0, -2.6),
  /** Where the piercer stands beside the chair. */
  piercer: vec2(1.2, -2.4),
  /** Glass jewelry cases down both side walls. */
  cases: [
    { x0: -4.9, x1: -4.1, z0: -2.5, z1: 1.5 },
    { x0: 4.1, x1: 4.9, z0: -2.5, z1: 1.5 },
  ],
  door: { position: [-126, -266.4] as const, landing: [-126, -263] as const },
} as const;

/** The salon's other fixtures, all against a wall so the open floor is the
 * walkway: the shampoo bowl pair and the waiting bench on the west wall, the
 * magazine table and drinks cart by them, the retail cabinet under the
 * product wall on the east. */
export const SALON_FIXTURES = {
  bowls: { x0: -6, x1: -4.9, z0: -1.5, z1: 0.3 },
  bench: { x0: -6, x1: -5.1, z0: 2, z1: 3.8 },
  table: { x0: -4.9, x1: -4.3, z0: 2.6, z1: 3.2 },
  cart: { x0: -4.45, x1: -3.55, z0: 3.95, z1: 4.45 },
  retail: { x0: 5.5, x1: 6, z0: -1.6, z1: 1.9 },
} as const;

/** Walkable floor polygons (room-local meters); walking clamps to them. */
export const SALON_FLOOR = box(
  SALON.bounds.x0,
  SALON.bounds.z0,
  SALON.bounds.x1,
  SALON.bounds.z1,
);
/** Solid salon furniture; the mirror counter spans the back wall, 0.8 m deep. */
export const SALON_BLOCKERS: readonly (readonly Vec2[])[] = [
  box(SALON.desk.x0, SALON.desk.z0, SALON.desk.x1, SALON.desk.z1),
  // the mirror counter along the back wall
  box(SALON.bounds.x0, SALON.bounds.z0, SALON.bounds.x1, SALON.bounds.z0 + 0.8),
  ...Object.values(SALON_FIXTURES).map((f) => box(f.x0, f.z0, f.x1, f.z1)),
];

export const PARLOR_FLOOR = box(
  PARLOR.bounds.x0,
  PARLOR.bounds.z0,
  PARLOR.bounds.x1,
  PARLOR.bounds.z1,
);
/** The sterilizing and jewelry counters along the back wall, either side of the chair. */
export const PARLOR_COUNTERS = [
  { x0: -4.9, x1: -1.6, z0: -4, z1: -3.4 },
  { x0: 1.6, x1: 4.9, z0: -4, z1: -3.4 },
] as const;
/** Solid parlor furniture: the jewelry cases and back counters. */
export const PARLOR_BLOCKERS: readonly (readonly Vec2[])[] = [
  ...PARLOR.cases.map((c) => box(c.x0, c.z0, c.x1, c.z1)),
  ...PARLOR_COUNTERS.map((c) => box(c.x0, c.z0, c.x1, c.z1)),
];
