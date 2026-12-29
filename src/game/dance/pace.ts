// How fast the player moves on foot: a stroll in her chosen walk style for a
// short trip, a hurry at the brisk game pace (the jog clip, see stride.ts
// needsRun) for a long one, like GTA. A stroll runs at her style clip's own
// pace (a touch brisk) so the clip plants its feet and the style shows; a
// hurry keeps long distances quick. The pace ramps between the two in a
// fraction of a second, and the clip crossfade in the doll hides the swap. Pure.

import { RUN_SPEED, SPRINT_SPEED, type RunMode } from "./stamina.ts";
import { WALK_SPEED } from "../core/walk.ts";
import { MAX_TEMPO } from "./stride.ts";

/** A stroll plays its clip a little fast (within the walk tempo clamp). */
export const STROLL_TEMPO = 1.2;
/** A click trip hurries when strolling it would take longer than this many
 * seconds (so a slow style hurries sooner and no style feels slow), up to
 * HURRY_DISTANCE meters; once hurrying she keeps on until about SLOW_SECONDS
 * of stroll from the target (at most SLOW_DISTANCE meters), so a trip does
 * not flicker (the gap between the two thresholds is the hysteresis). */
export const HURRY_SECONDS = 3;
/** Seconds of stroll left under which a hurry settles back (see above). */
export const SLOW_SECONDS = 1;
/** Cap, meters, on the distance at which a click trip starts hurrying. */
export const HURRY_DISTANCE = 7;
/** Cap, meters, on the distance at which a hurry settles back to a stroll. */
export const SLOW_DISTANCE = 2.5;
/** Seconds of held keys or stick before she hurries. */
export const HURRY_AFTER = 1;
/** How fast the pace changes, m/s per second. */
export const PACE_RAMP = 4;

/** Her pace for a short trip, m/s: her style's clip pace (m/s, `undefined`
 * for none, like a wheelchair) at a brisk tempo, never above the hurry. */
export function strollPace(clipSpeed: number | undefined): number {
  if (!(clipSpeed !== undefined && clipSpeed > 0)) return WALK_SPEED;
  return Math.min(WALK_SPEED, clipSpeed * Math.min(STROLL_TEMPO, MAX_TEMPO));
}

/** Meters left to a clicked target past which she starts to hurry. */
export function hurryDistance(clipSpeed: number | undefined): number {
  return Math.min(HURRY_DISTANCE, strollPace(clipSpeed) * HURRY_SECONDS);
}

/** Meters left under which a hurry settles back to a stroll. */
export function slowDistance(clipSpeed: number | undefined): number {
  return Math.min(SLOW_DISTANCE, strollPace(clipSpeed) * SLOW_SECONDS);
}

/** The player's pace over time. */
export type PaceState = {
  /** Ground speed she is walking at, m/s. */
  pace: number;
  /** In a hurry (long trip). */
  hurry: boolean;
  /** Seconds the move keys or stick have been held. */
  heldFor: number;
};

/** A fresh pace: strolling, nothing held. */
export function createPace(clipSpeed: number | undefined): PaceState {
  return { pace: strollPace(clipSpeed), hurry: false, heldFor: 0 };
}

/** What she is doing this frame. */
export type PaceInput = {
  /** Her style clip's ground speed, m/s (naturalPace). */
  clipSpeed: number | undefined;
  /** Meters left to a clicked target, or null without one. */
  remaining: number | null;
  /** Move keys or stick held. */
  held: boolean;
  /** Hands full (carrying furniture): never a hurry, so the carry walk shows. */
  handsFull?: boolean;
  /** Active exertion mode from stamina: run (Shift) or sprint (double-tap Shift + W/Up). */
  runMode?: RunMode;
};

/** Advances `s` by `dt` seconds and returns it (mutates `s`, allocation-free).
 * A non-finite or negative `dt` counts as 0. */
export function stepPace(
  s: PaceState,
  input: PaceInput,
  dt: number,
): PaceState {
  // `mode` is the exertion mode, but only while she is moving on her own feet
  // with free hands.
  const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
  s.heldFor = input.held ? s.heldFor + step : 0;
  const { remaining } = input;
  const mode: RunMode =
    input.held && !input.handsFull ? (input.runMode ?? "walk") : "walk";
  // Hurry decision, in priority order: carrying never hurries; run/sprint
  // always do; held keys hurry after HURRY_AFTER seconds; a click trip hurries
  // by remaining distance, with a lower bar to stay hurrying (hysteresis).
  if (input.handsFull) s.hurry = false;
  else if (mode !== "walk") s.hurry = true;
  else if (input.held) s.hurry = s.heldFor >= HURRY_AFTER;
  else if (remaining !== null && Number.isFinite(remaining))
    s.hurry =
      remaining >
      (s.hurry
        ? slowDistance(input.clipSpeed)
        : hurryDistance(input.clipSpeed));
  else s.hurry = false;
  const want =
    mode === "sprint"
      ? SPRINT_SPEED
      : mode === "run"
        ? RUN_SPEED
        : s.hurry
          ? WALK_SPEED
          : strollPace(input.clipSpeed);
  // ramp toward the wanted pace by at most PACE_RAMP m/s per second
  const move = PACE_RAMP * step;
  s.pace += Math.max(-move, Math.min(move, want - s.pace));
  return s;
}

/** Ground speed, m/s: her pace times the substance and need `quick` factor.
 * With hands full the factor is capped at 1 (a rush adds nothing), or the
 * boosted speed passes the carry clip's tempo limit and the run clip would
 * replace the carry walk (stride.ts needsRun). */
export function groundSpeed(
  pace: number,
  quick: number,
  handsFull: boolean,
): number {
  return pace * (handsFull ? Math.min(quick, 1) : quick);
}
