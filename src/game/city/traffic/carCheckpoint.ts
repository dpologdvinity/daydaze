// Throttled driving checkpoints and safe resume spawns for active city drives
// (e.g. reloading mid-drive or resuming a timed courier contract). Pure.

import { clampToArea, type WalkArea } from "../../area.ts";
import type { Spawn } from "../../rooms.ts";
import { exitPoint, type ParkedCar } from "./drive.ts";

/** Minimum milliseconds between periodic driving checkpoint writes. */
export const CHECKPOINT_INTERVAL_MS = 2000;
/** Meters moved that make a checkpoint worth writing. */
const MIN_MOVE = 1.5;
/** Radians turned that make a checkpoint worth writing. */
const MIN_TURN = 0.15;
/** Fuel or damage change (0..1 scale) that makes a checkpoint worth writing. */
const MIN_DELTA = 0.02;

/** Whether `next` should be persisted as a driving checkpoint given the last
 * saved snapshot and milliseconds elapsed since it was written. Never for a
 * non-finite pose; always when nothing was saved yet; otherwise only after
 * CHECKPOINT_INTERVAL_MS and a meaningful change (moved, turned, or fuel or
 * damage shifted; missing fuel counts as full and missing damage as none). */
export function shouldSaveCarCheckpoint(
  last: ParkedCar | null,
  next: ParkedCar,
  elapsedMs: number,
): boolean {
  if (
    !Number.isFinite(next.at[0]) ||
    !Number.isFinite(next.at[1]) ||
    !Number.isFinite(next.yaw)
  ) {
    return false;
  }
  if (!last) return true;
  if (elapsedMs < CHECKPOINT_INTERVAL_MS) return false;
  const moved = Math.hypot(next.at[0] - last.at[0], next.at[1] - last.at[1]);
  // Wrap the yaw difference into (-pi, pi] before comparing.
  const turned = Math.abs(
    Math.atan2(Math.sin(next.yaw - last.yaw), Math.cos(next.yaw - last.yaw)),
  );
  const fuelDelta = Math.abs((next.fuel ?? 1) - (last.fuel ?? 1));
  const damageDelta = Math.abs((next.damage ?? 0) - (last.damage ?? 0));
  return (
    moved >= MIN_MOVE ||
    turned >= MIN_TURN ||
    fuelDelta >= MIN_DELTA ||
    damageDelta >= MIN_DELTA
  );
}

/** A safe walking spawn beside `car` when resuming a saved courier run: the
 * point where you step out (about 2.2 m off its left side, see exitPoint)
 * clamped into the walkable `area`, facing the car's heading. Falls back to
 * `fallback` if the saved car state is missing or non-finite. */
export function courierResumeSpawn(
  car: ParkedCar | null | undefined,
  area: WalkArea,
  fallback: Spawn,
): Spawn {
  if (
    !car ||
    !Number.isFinite(car.at[0]) ||
    !Number.isFinite(car.at[1]) ||
    !Number.isFinite(car.yaw)
  ) {
    return fallback;
  }
  const position = clampToArea(
    area,
    exitPoint({ position: car.at, yaw: car.yaw, speed: 0 }),
  );
  return { position, yaw: car.yaw };
}
