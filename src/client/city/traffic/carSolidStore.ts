// Store for the city's moving vehicle solids: the player's parked car (filled
// by CityScene when she is not driving) and the active traffic cars (filled by
// Traffic). SolidVolume slot objects are reused through carTierSolids once
// warmed up, so PlayerController's per-frame reads (collectDynamicSolids)
// allocate nothing in steady state.

import { carTierSolids } from "../../../game/city/traffic/carSolids.ts";
import { ROAD_HEIGHT } from "../../../game/city/buildings/ground.ts";
import type { BodyKey } from "../../../game/driving/bodies.ts";
import type { SolidVolume } from "../../../game/core/solids.ts";

/**
 * Input describing a dynamic car solid. `yaw` uses the `traffic.ts` /
 * `carTierSolids` convention (`0` faces `+x`). Callers using walk/OBB yaw
 * (`0` faces `+z`, like `PlayerCar`) must subtract `Math.PI / 2`.
 */
export type DynamicCarSolidInput = {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly body: BodyKey | "jeepney";
  readonly baseY?: number;
};

/** Input for an identified traffic car slot. */
export type TrafficCarSolidInput = DynamicCarSolidInput & {
  readonly id: string;
};

// The player's parked car's solids, then all active traffic cars' solids.
const _playerCarSolids: SolidVolume[] = [];
const _trafficSolids: SolidVolume[] = [];

/**
 * Sets or clears the player's parked car solid volumes. Pass `null` while
 * driving or when leaving the city. Reuses internal slot objects after warmup.
 */
export function setPlayerParkedCar(car: DynamicCarSolidInput | null): void {
  _playerCarSolids.length = 0;
  if (!car) return;
  carTierSolids(
    "player-car",
    car.x,
    car.z,
    car.yaw,
    car.body,
    car.baseY ?? ROAD_HEIGHT,
    _playerCarSolids,
  );
}

/** The current player-parked vehicle is a solid for pedestrian movement. */
export function parkedCarSolids(): readonly SolidVolume[] {
  return _playerCarSolids;
}

/** Clears all dynamic traffic car solids without shrinking the backing buffer. */
export function clearTrafficSolids(): void {
  _trafficSolids.length = 0;
}

/**
 * Replaces the dynamic traffic car solids from `cars` (up to `count`, default
 * `cars.length`). Reuses internal slot objects after warmup.
 */
export function setTrafficSolids(
  cars: readonly TrafficCarSolidInput[],
  count: number = cars.length,
): void {
  _trafficSolids.length = 0;
  const n = Math.min(count, cars.length);
  for (let i = 0; i < n; i++) {
    const car = cars[i];
    carTierSolids(
      car.id,
      car.x,
      car.z,
      car.yaw,
      car.body,
      car.baseY ?? ROAD_HEIGHT,
      _trafficSolids,
    );
  }
}

/**
 * Appends one active traffic car's tiered solids into the backing buffer.
 * Call `clearTrafficSolids()` before pushing a frame's vehicles.
 */
export function pushTrafficSolid(
  id: string,
  x: number,
  z: number,
  yaw: number,
  body: BodyKey | "jeepney",
  baseY: number = ROAD_HEIGHT,
): void {
  carTierSolids(id, x, z, yaw, body, baseY, _trafficSolids);
}

/**
 * Copies all active dynamic car solid references (player's parked car and
 * traffic cars) into `out` and returns the count written. Allocates nothing
 * once `out` has grown to its working size.
 */
export function collectDynamicSolids(out: SolidVolume[]): number {
  out.length = 0;
  for (let i = 0; i < _playerCarSolids.length; i++) {
    out.push(_playerCarSolids[i]);
  }
  for (let i = 0; i < _trafficSolids.length; i++) {
    out.push(_trafficSolids[i]);
  }
  return out.length;
}
