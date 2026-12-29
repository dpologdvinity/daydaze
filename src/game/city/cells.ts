// The city is cut into 64 m cells; the renderer streams the ones near the
// player. Cells are indexed from the north-west (minimum x and z) corner of
// the city bounds.
import type { Vec2 } from "../core/walk.ts";
import { CITY_BOUNDS, type Neighborhood } from "./layout.ts";

export { CELL_SIZE, VIEW_RADIUS } from "./tuning.ts";
import { CELL_SIZE } from "./tuning.ts";

/** Cells across, west to east (x); 14 x 64 m = 896 m, the bounds' width. */
export const CELLS_X = 14;
/** Cells down, north to south (z); 11 x 64 m = 704 m, the bounds' depth.
 * Together with CELLS_X they cover CITY_BOUNDS exactly. */
export const CELLS_Z = 11;

const ORIGIN = CITY_BOUNDS[0][0];
const ORIGIN_Z = CITY_BOUNDS[0][1];

/** One streaming cell: grid index (`cx`, `cz`), its square in meters (x0/z0
 * inclusive north-west corner to x1/z1) and the neighborhood at its center. */
export type Cell = {
  key: string;
  cx: number;
  cz: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  neighborhood: Neighborhood;
};

/** The neighborhood a point belongs to. South of the old city edge (z > 192)
 * is Beachside, except the Fairground in its north-east corner (192 < z <
 * 249, x > 192); north of z = -192 is Uptown (east), Suburbia (west) or the
 * Arts District (between, |x| <= 192); then Little Manila west of x = -192,
 * Chinatown and Koreatown east of x = 192, else Nightlife Row east of the
 * cross street at x = 64 and Downtown west of it. */
export function neighborhoodAt(p: Vec2): Neighborhood {
  if (p[1] > 192 && p[1] < 249 && p[0] > 192) return "fairground";
  if (p[1] > 192) return "beachside";
  if (p[1] < -192)
    return p[0] > 192 ? "uptown" : p[0] < -192 ? "suburbia" : "arts-district";
  if (p[0] < -192) return "little-manila";
  if (p[0] > 192) return "chinatown-koreatown";
  return p[0] >= 64 ? "nightlife-row" : "downtown";
}

/** Builds the cell at grid index (cx, cz), counted from the city's north-west
 * (minimum x, z) origin. */
function cellOf(cx: number, cz: number): Cell {
  const x0 = ORIGIN + cx * CELL_SIZE;
  const z0 = ORIGIN_Z + cz * CELL_SIZE;
  const x1 = x0 + CELL_SIZE;
  const z1 = z0 + CELL_SIZE;
  return {
    key: `${cx},${cz}`,
    cx,
    cz,
    x0,
    z0,
    x1,
    z1,
    neighborhood: neighborhoodAt([(x0 + x1) / 2, (z0 + z1) / 2]),
  };
}

/** Every cell of the grid, row-major (x fastest); built once at load. */
export const ALL_CELLS: readonly Cell[] = Array.from(
  { length: CELLS_X * CELLS_Z },
  (_, i) => cellOf(i % CELLS_X, Math.floor(i / CELLS_X)),
);

/** The cell holding a point, clamped to the grid at the city edge. */
export function cellAt(p: Vec2): Cell {
  const index = (v: number, origin: number, count: number) =>
    Math.min(count - 1, Math.max(0, Math.floor((v - origin) / CELL_SIZE)));
  return cellOf(index(p[0], ORIGIN, CELLS_X), index(p[1], ORIGIN_Z, CELLS_Z));
}

/** Every cell whose square comes within `radius` meters of `center`. */
export function cellsWithin(center: Vec2, radius: number): Cell[] {
  return ALL_CELLS.filter((cell) => {
    const nx = Math.min(Math.max(center[0], cell.x0), cell.x1);
    const nz = Math.min(Math.max(center[1], cell.z0), cell.z1);
    return Math.hypot(nx - center[0], nz - center[1]) <= radius;
  });
}
