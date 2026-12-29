// Default city-solid wrapper for carApproachRoute. Tests and pure callers use
// this directly; client bundles call carApproachRouteWith from carRouteCore.ts
// with lazy-loaded solids from cityStaticStore.ts.
import type { WalkArea } from "../../area.ts";
import type { SolidVolume } from "../../core/solids.ts";
import type { Vec2 } from "../../core/walk.ts";
import { PARKED_CAR_SOLIDS } from "./carSolids.ts";
import { carApproachRouteWith } from "./carRouteCore.ts";
import { CITY_SOLIDS } from "../citySolids.ts";
import { CITY_AREA } from "../layout.ts";

/** Everything a walker must route around in the city, built once. */
const CITY_AND_PARKED_SOLIDS: readonly SolidVolume[] = [
  ...CITY_SOLIDS,
  ...PARKED_CAR_SOLIDS,
];

/**
 * Plans a waypoint route from `from` to `to` ([x, z] meters) to approach a
 * parked car without walking through buildings, parked cars, furniture
 * solids, or venue doors. Uses the city's solids plus parked cars when `area`
 * is the city; pass `solids` to override them (or to plan in another area).
 */
export function carApproachRoute(
  from: Vec2,
  to: Vec2,
  area: WalkArea = CITY_AREA,
  solids?: readonly SolidVolume[],
): Vec2[] {
  const activeSolids =
    solids ?? (area === CITY_AREA ? CITY_AND_PARKED_SOLIDS : undefined);
  return carApproachRouteWith(from, to, area, activeSolids);
}
