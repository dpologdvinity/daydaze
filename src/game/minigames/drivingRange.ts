// Skyline Driving Range: a two-level range of tee bays in the Arts
// District, looking out over a floodlit range of target greens
// (golfRange.ts in ../venues/outdoors/) to the city skyline. This module holds
// the room's layout only; the shot rules are in golfRange.ts.
import type { Vec2 } from "../core/walk.ts";

/** Tee bays along the front of the range; you hit from the middle one. */
export const BAY_XS: readonly number[] = [-6, -3, 0, 3, 6];
/** Depth of the tee line (room z); `TEE` is the middle bay's tee. */
export const TEE_Z = -2;
export const TEE: Vec2 = [0, TEE_Z];
/** Converts a point in range space (golfRange.ts: x across, z downrange) to
 * room space, where downrange is -z. */
export function rangeToRoom([x, z]: Vec2): Vec2 {
  return [TEE[0] + x, TEE[1] - z];
}
/** The walkable floor's bounds, room meters. */
export const FLOOR_BOUNDS = { x0: -8.5, x1: 8.5, z0: -1.2, z1: 6 } as const;
/** Benches behind the bays. */
export const BENCH_Z = 2.4;
/** Seat positions on the benches. */
export const BENCH_SEATS: readonly Vec2[] = [-4.5, -3.5, 3.5, 4.5].map(
  (x): Vec2 => [x, BENCH_Z],
);
/** A ball dispenser at the left of every bay, against its divider. */
export const DISPENSER_Z = 0.3;
export const DISPENSERS: readonly Vec2[] = BAY_XS.map((x): Vec2 => [
  x - 1.15,
  DISPENSER_Z,
]);
/** The exit trigger and where she appears on entering. */
export const EXIT: Vec2 = [0, 5.6];
export const SPAWN: Vec2 = [0, 4.4];
/** The range's door in the city (city meters): the door and the landing she
 * returns to. */
export const RANGE_DOOR = {
  position: [184, -266.4] as const,
  landing: [184, -263] as const,
};
/** The range's footprint in the city, meters. */
export const RANGE_LOT = { x0: 172, x1: 196, z0: -292, z1: -268 } as const;

// The four corners of an axis-aligned rectangle, as a polygon.
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}
/** The floor as a polygon. */
export const FLOOR: readonly Vec2[] = box(
  FLOOR_BOUNDS.x0,
  FLOOR_BOUNDS.z0,
  FLOOR_BOUNDS.x1,
  FLOOR_BOUNDS.z1,
);
/** What she cannot walk through (dividers, dispensers, benches). */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  // the bay dividers between the tee mats
  ...[-4.5, -1.5, 1.5, 4.5].map((x) =>
    box(x - 0.1, FLOOR_BOUNDS.z0, x + 0.1, TEE_Z + 1.6),
  ),
  ...DISPENSERS.map(([x, z]) => box(x - 0.2, z - 0.18, x + 0.2, z + 0.18)),
  // the benches: thin, both sides clear
  box(-5.4, BENCH_Z - 0.1, -2.6, BENCH_Z + 0.1),
  box(2.6, BENCH_Z - 0.1, 5.4, BENCH_Z + 0.1),
];
