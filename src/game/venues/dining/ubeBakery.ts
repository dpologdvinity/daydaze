// Purple Pandesal Bakery's Meshy window display (#907): a stepped ceramic
// stand on a pandan-green base, standing against the glass of the front-left
// window bay and facing the street, so it reads from the sidewalk and from
// the tables. Its footprint is one constant the client fits the model to and
// BLOCKERS keep solid, so the two cannot drift apart. Room-local meters,
// +z toward the street (game/city/buildings/walkInShells.ts), like the standard food shell.
import type { Vec2 } from "../../core/walk.ts";

/** The display's center and half-extents (its base is the model's footprint,
 * 1.2 by 0.75 m fitted); the glass is the front wall's inner face at z 5.4. */
export const WINDOW_DISPLAY = {
  x: -2.6,
  z: 4.95,
  halfX: 0.6,
  halfZ: 0.375,
} as const;

/** The model's fitted height, base to the top tier. */
export const DISPLAY_HEIGHT = 1.15;

/**
 * The display's three treads, front to back, relative to the display's center
 * on the floor (the model's tread tops, fitted to the footprint above): the
 * height of each, and the z (toward the street) its goods stand at. The
 * client sets the day's sweets on them.
 */
export const DISPLAY_TREADS = [
  { y: 0.36, z: 0.15 },
  { y: 0.69, z: 0 },
  { y: 0.99, z: -0.14 },
] as const;

/** Rectangle as a four-corner polygon ([x, z] meters, room-local). */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** The display is solid (the only blocker this module adds); the tables, chairs and counter keep the shared plan. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  box(
    WINDOW_DISPLAY.x - WINDOW_DISPLAY.halfX,
    WINDOW_DISPLAY.z - WINDOW_DISPLAY.halfZ,
    WINDOW_DISPLAY.x + WINDOW_DISPLAY.halfX,
    WINDOW_DISPLAY.z + WINDOW_DISPLAY.halfZ,
  ),
];
