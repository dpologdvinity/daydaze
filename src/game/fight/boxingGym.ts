// Walk-in gym layout, with a floor-level ring and a clear route to its door.
// All coordinates are meters: BOXING_LOT and BOXING_DOOR are in city space,
// the rest are room-local to the gym interior. Used by the city layout and the
// fight scene in src/client/.
import type { Vec2 } from "../core/walk.ts";

/** City building id for the gym. */
export const BOXING_BUILDING = "boxing-gym";
/** City-space footprint of the gym lot (x0 < x1, z0 < z1). */
export const BOXING_LOT = { x0: 136, x1: 176, z0: -96, z1: -70 } as const;
/** City-space door on the lot's sidewalk side (its south edge, +z, since the
 * lot spans z -96 to -70). */
export const BOXING_DOOR: Vec2 = [156, -68.5];
/** Walkable interior polygon, room-local: x -6.7 to 6.7, z -5.7 (back wall,
 * north) to 5.7 (front, south). */
export const BOXING_FLOOR: readonly Vec2[] = [
  [-6.7, -5.7],
  [6.7, -5.7],
  [6.7, 5.7],
  [-6.7, 5.7],
];
/** Where the player appears on entering (near the door, south end); the
 * opponent waits in the ring toward the north. */
export const BOXING_SPAWN: Vec2 = [0, 4.5];
/** The ring opponent's standing spot, room-local. */
export const BOXING_OPPONENT: Vec2 = [0, -1.1];
/** Where the opponent stands in the adult-preview bar encounter (a spot in the
 * bar room, beside its open dance floor, not in the gym). */
export const BAR_OPPONENT: Vec2 = [2.6, 1.1];
/** Solid polygons (one block along each side wall, x ±4.8 to ±6.3), room-local. */
export const BOXING_BLOCKERS: readonly (readonly Vec2[])[] = [
  [
    [-6.3, -4.7],
    [-4.8, -4.7],
    [-4.8, 3.4],
    [-6.3, 3.4],
  ],
  [
    [4.8, -4.7],
    [6.3, -4.7],
    [6.3, 3.4],
    [4.8, 3.4],
  ],
];
