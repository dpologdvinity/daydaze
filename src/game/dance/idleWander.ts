// Where a standing NPC drifts while she waits: staff step around their
// station and patrons mill about, instead of holding one spot all night.
// Time is cut into slots (a little longer or shorter per NPC, and offset, so
// a room never moves in unison). Each slot picks a goal: back to her own spot,
// or a step out to a point within her radius, plus a small turn to face
// something. Pure and deterministic, allocation-free (the goal is written into
// a caller-owned object), so a per-frame caller costs nothing.

import { mix } from "./idlePlan.ts";

/** Seconds a standing NPC keeps one goal, before her per-seed stretch. */
export const WANDER_SLOT_SECONDS = 9;
/** Largest turn, either way, from her station's facing (radians). */
const MAX_TURN = 0.6;
/** Share of slots she spends back on her own spot. */
const HOME_SHARE = 0.4;

/** A wander goal: an offset from her station, in her station's frame, and a
 * facing relative to it. */
export type WanderGoal = { x: number; z: number; yaw: number };

export const newWanderGoal = (): WanderGoal => ({ x: 0, z: 0, yaw: 0 });

/** A hash as a number in [0, 1). The small second argument (1-6 below) is a
 * salt, so each draw for the same seed or slot is independent. */
const unit = (a: number, b: number): number => mix(a, b) / 4294967296;

/** Writes into `out` the goal of NPC `seed` at time `t` seconds, within
 * `radius` meters of her spot, and returns it. */
export function wanderGoal(
  seed: number,
  t: number,
  radius: number,
  out: WanderGoal,
): WanderGoal {
  const length = WANDER_SLOT_SECONDS * (0.8 + 0.4 * unit(seed, 1));
  const slot = Math.floor(t / length + unit(seed, 2));
  const key = mix(seed, slot);
  out.yaw = (unit(key, 3) - 0.5) * 2 * MAX_TURN;
  if (unit(key, 4) < HOME_SHARE) {
    out.x = 0;
    out.z = 0;
    return out;
  }
  const angle = unit(key, 5) * Math.PI * 2;
  const dist = radius * (0.4 + 0.6 * unit(key, 6));
  out.x = Math.sin(angle) * dist;
  out.z = Math.cos(angle) * dist;
  return out;
}
