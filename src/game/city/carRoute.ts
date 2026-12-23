// Default city-solid wrapper for carApproachRoute. Tests and pure callers use
// this directly; client bundles call carApproachRouteWith from carRouteCore.ts
// with lazy-loaded solids from cityStaticStore.ts.
import type { WalkArea } from "../area.ts";
import type { SolidVolume } from "../solids.ts";
import type { Vec2 } from "../walk.ts";
import { PARKED_CAR_SOLIDS } from "./carSolids.ts";
import { carApproachRouteWith, isDirectClearWith } from "./carRouteCore.ts";
import { CITY_SOLIDS } from "./citySolids.ts";
import { CITY_AREA } from "./layout.ts";

const CITY_AND_PARKED_SOLIDS: readonly SolidVolume[] = [
  ...CITY_SOLIDS,
  ...PARKED_CAR_SOLIDS,
];

/**
 * Checks whether a direct straight-line walk from `from` to `to` stays on
 * walkable ground, avoids blockers and solids, and crosses no venue door triggers.
 */
export function isDirectClear(
  from: Vec2,
  to: Vec2,
  area: WalkArea = CITY_AREA,
  solids?: readonly SolidVolume[],
): boolean {
  const activeSolids =
    solids ?? (area === CITY_AREA ? CITY_AND_PARKED_SOLIDS : undefined);
  return isDirectClearWith(from, to, area, activeSolids);
}

/**
 * Plans a waypoint route from `from` to `to` to approach a parked car without
 * walking through buildings, parked cars, furniture solids, or venue doors.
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
