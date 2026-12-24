// What the city's ground is underfoot, for the footstep sounds: pavement,
// the boardwalk's planks, beach sand, park lawns, gravel yards or puddles. Pure.
import { BOARDWALK, CITY_SURFACES, PARK, WATER_Z } from "./layout.ts";
import { DOG_PARK, MARKET_GREEN, PATH_EW, PATH_NS } from "./park.ts";

export type Ground =
  "pavement" | "wood" | "sand" | "grass" | "gravel" | "puddle";

/** Top surface heights matching `surfaceStyle` in `plan.ts` (meters). */
export const ROAD_HEIGHT = 0.04;
export const SIDEWALK_HEIGHT = 0.14;

type SurfaceBox = {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  height: number;
};

const SURFACE_BOXES: readonly SurfaceBox[] = CITY_SURFACES.map((s) => {
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const [x, z] of s.polygon) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  return {
    x0,
    x1,
    z0,
    z1,
    height: s.kind === "road" ? ROAD_HEIGHT : SIDEWALK_HEIGHT,
  };
});

const inBox = (
  box: { x0: number; x1: number; z0: number; z1: number },
  x: number,
  z: number,
) => x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1;

/** The rendered top height (meters) of the city surface at (x, z), so feet
 * rest on sidewalks, squares, boardwalk, sand, lawns, and roads. */
export function surfaceHeightAt(x: number, z: number): number {
  let max = 0;
  for (const box of SURFACE_BOXES) {
    if (box.height > max && inBox(box, x, z)) {
      max = box.height;
      if (max === SIDEWALK_HEIGHT) return max;
    }
  }
  return max;
}

/** The ground at a city point (x, z in meters). */
export function groundAt(x: number, z: number): Ground {
  if (z >= BOARDWALK.z0 && z <= BOARDWALK.z1) return "wood";
  if (z >= WATER_Z - 3 && z <= WATER_Z + 4) return "puddle";
  if (z > BOARDWALK.z1 && z < WATER_Z) return "sand";
  if (inBox(DOG_PARK, x, z) || inBox(MARKET_GREEN, x, z)) return "gravel";
  if (inBox(PATH_EW, x, z) || inBox(PATH_NS, x, z)) return "pavement";
  if (inBox(PARK, x, z)) return "grass";
  return "pavement";
}
