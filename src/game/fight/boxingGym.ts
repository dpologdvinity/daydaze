// Walk-in gym layout, with a floor-level ring and a clear route to its door.
import type { Vec2 } from "../world/walk.ts";

export const BOXING_BUILDING = "boxing-gym";
export const BOXING_LOT = { x0: 136, x1: 176, z0: -96, z1: -70 } as const;
export const BOXING_DOOR: Vec2 = [156, -68.5];
export const BOXING_FLOOR: readonly Vec2[] = [
  [-6.7, -5.7],
  [6.7, -5.7],
  [6.7, 5.7],
  [-6.7, 5.7],
];
export const BOXING_SPAWN: Vec2 = [0, 4.5];
export const BOXING_OPPONENT: Vec2 = [0, -1.1];
/** The adult-preview bar encounter is beside the open dance floor. */
export const BAR_OPPONENT: Vec2 = [2.6, 1.1];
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
