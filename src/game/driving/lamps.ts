// Where each downloaded car body's head and tail lamps are, for the night glow
// drawn around them (src/client/city/traffic/carGlow.ts). Pure data: no three.js.

import type { BodyKey } from "./bodies.ts";

/**
 * One lamp of a pair, in meters in the body's frame (x sideways, y up, z toward
 * the nose). It is the +x lamp; the other is its mirror across x = 0.
 */
export type LampSpot = readonly [x: number, y: number, z: number];

/** Printed as `CARLAMPS` by art/cars/import.py (scripts/import-cars.sh). */
/** Head and tail lamp spot of each car body (the `+x` lamp of each pair). */
export const BODY_LAMPS: Readonly<
  Record<BodyKey, { head: LampSpot; tail: LampSpot }>
> = {
  sedan: { head: [0.569, 0.689, 1.939], tail: [0.606, 0.868, -1.939] },
  hatch: { head: [0.523, 0.695, 1.699], tail: [0.59, 0.839, -1.727] },
  suv: { head: [0.595, 0.844, 2.146], tail: [0.55, 1.194, -2.094] },
  coupe: { head: [0.575, 0.662, 1.919], tail: [0.494, 0.967, -1.894] },
  sports: { head: [0.625, 0.648, 1.915], tail: [0.619, 1.006, -2.023] },
  cop: { head: [0.544, 0.616, 2.161], tail: [0.671, 0.649, -2.201] },
  taxi: { head: [0.521, 0.589, 2.069], tail: [0.643, 0.62, -2.11] },
  ambulance: { head: [0.793, 1.153, 2.914], tail: [0.899, 1.012, -2.803] },
  schoolbus: { head: [1.236, 0.466, 3.93], tail: [1.181, 0.655, -3.898] },
};

/** Halos per car: two head and two tail (the client draws one quad for each). */
export const HALOS_PER_CAR = 4;

/** What a car's night glow costs: the halo quads and one headlight-pool quad,
 * two triangles each, in two draws shared by every car (src/game/city/budget.ts). */
export const GLOW_TRIS_PER_CAR = (HALOS_PER_CAR + 1) * 2;
/** Draw calls the glow adds in total (not per car). */
export const GLOW_DRAWS = 2;
