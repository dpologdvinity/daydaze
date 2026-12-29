// Flip City Gymnastics: a gym on the Fairground forecourt. The blue spring
// floor in the middle (the routine, gymnastics.ts), the balance beam and
// uneven bars down the west, the vault and a trampoline down the east, the
// judges' table at the north. One layout, shared by the room's floor and blockers
// (rooms.ts), its seats and the client's scene.
import type { Vec2 } from "../../core/walk.ts";

/** Apparatus placement in room-local meters (x east, z south): the spring floor
 * (center and half size), the beam (x and z span), uneven bars, vault,
 * trampoline (center and radius) and the judges' table (x span, z). */
export const SPRING = { x: 0, z: -0.6, half: 3.6 } as const;
export const BEAM = { x: -7.6, z0: -4, z1: 2 } as const;
export const BARS = { x: -7.6, z: 5 } as const;
export const VAULT = { x: 7.6, z: -2 } as const;
export const TRAMPOLINE = { x: 7.6, z: 4, r: 1.3 } as const;
export const JUDGES = { x0: -2.4, x1: 2.4, z: -6.6 } as const;
/** The foam pit by the south-east corner, the still-rings frame at the
 * north-west and the equipment crates against the east wall (all clear of the
 * routine's floor). */
export const FOAM_PIT = { x0: 3.8, x1: 5.8, z0: 3.6, z1: 6 } as const;
export const RINGS = { x0: -5.9, x1: -4.1, z0: -5.6, z1: -4.4 } as const;
export const CRATES = { x0: 8.8, x1: 9.8, z0: -5.7, z1: -4.3 } as const;
/** Benches along the south wall, facing the floor. */
export const BENCH_Z = 7.2;
export const BENCH_SEATS: readonly Vec2[] = [-3, -2, 2, 3].map((x): Vec2 => [
  x,
  BENCH_Z,
]);
/** The room's walkable extent in room-local meters (x east, z south). */
export const FLOOR_BOUNDS = { x0: -10, x1: 10, z0: -6, z1: 8.6 } as const;
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 8.2];
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 6.4];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const GYM_DOOR = {
  position: [205, 240.5] as const,
  landing: [205, 243.6] as const,
};
/** The gym's lot on the forecourt in city coordinates (meters). */
export const GYM_LOT = { x0: 190, x1: 214, z0: 214, z1: 239 } as const;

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
  ...[FOAM_PIT, RINGS, CRATES].map((f) => box(f.x0, f.z0, f.x1, f.z1)),
  box(BEAM.x - 0.4, BEAM.z0, BEAM.x + 0.4, BEAM.z1),
  box(BARS.x - 1.2, BARS.z - 0.8, BARS.x + 1.2, BARS.z + 0.8),
  box(VAULT.x - 0.6, VAULT.z - 0.6, VAULT.x + 0.6, VAULT.z + 0.6),
  box(
    TRAMPOLINE.x - TRAMPOLINE.r,
    TRAMPOLINE.z - TRAMPOLINE.r,
    TRAMPOLINE.x + TRAMPOLINE.r,
    TRAMPOLINE.z + TRAMPOLINE.r,
  ),
];
