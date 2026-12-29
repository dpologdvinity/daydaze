// What the city's ground is underfoot, for the footstep sounds: pavement,
// the boardwalk's planks, beach sand, park lawns, gravel yards or puddles. Pure.
import { BOARDWALK, CITY_SURFACES, PARK, WATER_Z } from "../layout.ts";
import { DOG_PARK, MARKET_GREEN, PATH_EW, PATH_NS } from "../park/park.ts";
import type { Vec2 } from "../../core/walk.ts";

/** Footstep surface kinds, chosen by `groundAt`. */
export type Ground =
  "pavement" | "wood" | "sand" | "grass" | "gravel" | "puddle";

/** Top surface heights matching `surfaceStyle` in `plan.ts` (meters). */
/** Asphalt's top, 0.04 m. */
export const ROAD_HEIGHT = 0.04;
/** Every other raised surface's top (paving, sand, lawn, planks), 0.14 m. */
export const SIDEWALK_HEIGHT = 0.14;

/** Axis-aligned rectangle in city meters. */
type Box = { x0: number; x1: number; z0: number; z1: number };
/** A surface's bounds with its rendered top height (m). */
type SurfaceBox = Box & { height: number };

/** Inclusive point-in-rectangle test. */
const inBox = (box: Box, x: number, z: number) =>
  x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1;

/** Bounding box of a polygon; surfaces are treated as boxes for speed. */
function polygonBounds(polygon: readonly Vec2[]): Box {
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const [x, z] of polygon) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  return { x0, x1, z0, z1 };
}

/** Every city surface as a box with its top height, for `surfaceHeightAt`. */
const SURFACE_BOXES: readonly SurfaceBox[] = CITY_SURFACES.map((s) => ({
  ...polygonBounds(s.polygon),
  height: s.kind === "road" ? ROAD_HEIGHT : SIDEWALK_HEIGHT,
}));

/** The bounds of every road rectangle. */
const ROAD_BOXES: readonly Box[] = CITY_SURFACES.filter(
  (s) => s.kind === "road",
).map((s) => polygonBounds(s.polygon));

/** Sidewalks, squares and boardwalk sit at curb height. */
const RAISED_BOXES: readonly Box[] = CITY_SURFACES.filter(
  (s) => s.kind === "sidewalk" || s.kind === "square" || s.kind === "boardwalk",
).map((s) => polygonBounds(s.polygon));

/** The ground height (y in meters) at a city point (x, z in meters): the road's
 * top, the curb height on sidewalks, squares and the boardwalk, else 0. Sand
 * and lawns count as 0 here (they read as ground to the walk rules), unlike
 * `surfaceHeightAt`, which returns what is drawn. */
export function groundHeightAt(x: number, z: number): number {
  for (let i = 0; i < ROAD_BOXES.length; i++) {
    if (inBox(ROAD_BOXES[i], x, z)) return ROAD_HEIGHT;
  }
  for (let i = 0; i < RAISED_BOXES.length; i++) {
    if (inBox(RAISED_BOXES[i], x, z)) return SIDEWALK_HEIGHT;
  }
  return 0;
}

/** The rendered top height (meters) of the city surface at (x, z), so feet
 * rest on sidewalks, squares, boardwalk, sand, lawns, and roads. */
export function surfaceHeightAt(x: number, z: number): number {
  let max = 0;
  for (const box of SURFACE_BOXES) {
    if (box.height > max && inBox(box, x, z)) {
      max = box.height;
      if (max === SIDEWALK_HEIGHT) return max; // tallest kind: stop early
    }
  }
  return max;
}

/** The ground at a city point (x, z in meters). */
export function groundAt(x: number, z: number): Ground {
  // Order matters: the boardwalk, the surf band (a puddle strip at the water's
  // edge) and the sand win over the park yards, then park paths over lawn,
  // then paving everywhere else.
  if (z >= BOARDWALK.z0 && z <= BOARDWALK.z1) return "wood";
  if (z >= WATER_Z - 3 && z <= WATER_Z + 4) return "puddle";
  if (z > BOARDWALK.z1 && z < WATER_Z) return "sand";
  if (inBox(DOG_PARK, x, z) || inBox(MARKET_GREEN, x, z)) return "gravel";
  if (inBox(PATH_EW, x, z) || inBox(PATH_NS, x, z)) return "pavement";
  if (inBox(PARK, x, z)) return "grass";
  return "pavement";
}
