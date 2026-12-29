// The responding unit needs a clear spawn and a walkable approach to an arrest:
// where a police unit appears around the player (x, z meters), and when a
// stuck foot officer is sent in again. Pure; the city traffic and patrol code in
// src/client/ call these.
import { clampToArea, type WalkArea } from "../area.ts";
import type { Vec2 } from "../core/walk.ts";
import { hasPoliceSight } from "./wanted.ts";

/** How close (m) an officer walks up before stopping at the target. */
export const OFFICER_STOP_DISTANCE = 2.4;

// Whether `clear` holds at points about 0.15 m apart along the straight walk
// from `from` to just short of `target`.
function approachClear(
  from: Vec2,
  target: Vec2,
  clear: (at: Vec2) => boolean,
): boolean {
  const dx = target[0] - from[0];
  const dz = target[1] - from[1];
  const distance = Math.hypot(dx, dz);
  const reach = distance - OFFICER_STOP_DISTANCE;
  const samples = Math.ceil(reach / 0.15);
  for (let i = 0; i <= samples; i++) {
    const t = (i * reach) / samples / distance;
    if (!clear([from[0] + dx * t, from[1] + dz * t])) return false;
  }
  return true;
}

/** A spawn point for the responding unit: at 17, then 12, then 8 m from the
 * target, trying eight bearings 45 degrees apart starting from directly
 * behind `heading` (yaw, 0 faces +z; the spawn lies on the opposite side from
 * where she faces). It must be 7 m or more away after clamping to the walk
 * area, have an unblocked sight line, and, when `clear` is given, a clear
 * approach. Null when none qualifies. Cruisers retain their sight-line
 * dispatch; foot patrols need body clearance along their approach so a nearby
 * prop cannot stop them short of the arrest. */
export function findPursuitSpawn(
  area: WalkArea,
  target: Vec2,
  heading: number,
  clear?: (at: Vec2) => boolean,
): Vec2 | null {
  for (const distance of [17, 12, 8]) {
    for (let i = 0; i < 8; i++) {
      const angle = heading + (i * Math.PI) / 4;
      const at = clampToArea(area, [
        target[0] - Math.sin(angle) * distance,
        target[1] - Math.cos(angle) * distance,
      ]);
      if (
        Math.hypot(at[0] - target[0], at[1] - target[1]) >= 7 &&
        hasPoliceSight(at, target, area.blockers) &&
        (!clear || approachClear(at, target, clear))
      )
        return at;
    }
  }
  return null;
}

/** A foot officer that sees the player but makes almost no progress this long
 * (ms) is stuck on a prop, so the unit is re-dispatched from a clear approach. */
export const STALL_REDISPATCH_MS = 2000;

/** Stall time after one tick: grows while the officer wanted to move `step`
 * but moved under a quarter of it, resets when it makes progress or has
 * nothing to do (`step` 0, e.g. arrived or lost sight). */
export function stallMs(
  stalled: number,
  step: number,
  moved: number,
  dt: number,
): number {
  return step > 0 && moved < step * 0.25 ? stalled + dt : 0;
}
