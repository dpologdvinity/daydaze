// The shared plan of every food interior: an 8 m wide room with the counter
// on the back (north, -z) wall, the entrance at the front (south, +z) and one exit to the street.
// Pure numbers, so the rooms and the city's storefront doors agree.
import type { Vec2 } from "../core/walk.ts";
import { vec2 } from "../core/typed.ts";

/** The walkable floor as room-local [x, z] corners (meters): x from -4 to 4,
 * z from -0.6 (the counter's front edge, the back boundary) to 5.4. */
export const INTERIOR_FLOOR: readonly Vec2[] = [
  [-4, -0.6],
  [4, -0.6],
  [4, 5.4],
  [-4, 5.4],
];

/** Where the doll arrives from the street, facing the counter (yaw PI faces
 * -z, north). */
export const INTERIOR_SPAWN = { position: vec2(0, 3.8), yaw: Math.PI };

/** The spot that leads back out to the street, 1.2 m south of the spawn. */
export const INTERIOR_EXIT: Vec2 = [0, 5.0];
