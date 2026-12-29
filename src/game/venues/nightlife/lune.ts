// Lune Tasting Room, on Park Avenue in Uptown: a candlelit date spot. Two
// columns of tables for two down a center aisle, a chair either side of
// each, a grand piano at the back under the moon, and the pass where the
// server brings out the courses. Its door and spawn are the food
// interiors' (food/interiors.ts), so the street storefront lands you here.
import type { Vec2 } from "../../core/walk.ts";
import { vec2 } from "../../core/typed.ts";

/** The room's walkable extent in room-local meters (x east, z south). Door,
 * spawn and exit come from food/interiors.ts, not here. */
export const BOUNDS = { x0: -6, x1: 6, z0: -5, z1: 5.6 } as const;

/** The tables for two, by their centers; chairs north and south of each. */
export const TABLES: readonly Vec2[] = [-3, 3].flatMap((x) =>
  [-2.6, 0.2].map((z): Vec2 => [x, z]),
);
/** A table's half size (its blocker is the bounding square), a chair's distance
 * from the table center along z, and its seat height, all in meters. */
export const TABLE_HALF = 0.4;
export const CHAIR_OFFSET = 0.75;
export const CHAIR_HEIGHT = 0.47;

/** Each table's two chairs, facing across it. */
export const CHAIRS: readonly { at: Vec2; facing: Vec2; table: number }[] =
  TABLES.flatMap(([x, z], table) =>
    [-1, 1].map((side) => ({
      at: vec2(x, z + side * CHAIR_OFFSET),
      facing: vec2(x, z),
      table,
    })),
  );

/** Index into TABLES of the table where a couple is already on a date, so
 * its chairs aren't offered. */
export const DATE_TABLE = 3;

/** The grand piano at the back, the pianist on her bench before it. */
export const PIANO = { x0: -1.4, x1: 1.4, z0: -5, z1: -3.6 } as const;
/** Where the pianist sits on her bench. */
export const PIANIST: Vec2 = [0, -3.25];
/** The pass to the kitchen in the back right corner, the server by it. */
export const PASS = { x0: 2.4, x1: 6, z0: -5, z1: -4.2 } as const;
/** Where the server waits at the pass. */
export const SERVER: Vec2 = [4.6, -3.7];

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
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  ...TABLES.map(([x, z]) =>
    box(x - TABLE_HALF, z - TABLE_HALF, x + TABLE_HALF, z + TABLE_HALF),
  ),
  box(PIANO.x0, PIANO.z0, PIANO.x1, PIANO.z1),
  box(PASS.x0, PASS.z0, PASS.x1, PASS.z1),
];
