// Speedway race bots: pure-pursuit steering along the track's centerline, with
// a speed cap per skill and braking for the sharpest bend in the next 30 m.
// Pure and stateless: it maps a car's state to a CarInput each tick. Used by
// race.ts for every non-player car; no randomness, so races replay exactly.

import type { Vec2 } from "../core/walk.ts";
import type { CarInput, CarSpec, CarState } from "../driving/car.ts";
import type { Track } from "./track.ts";

/**
 * How hard a bot drives: longer lookahead and a higher share of top speed as
 * skill rises.
 */
export type BotSkill = "easy" | "medium" | "hard";

/** Pure-pursuit lookahead per skill, meters (grows with speed below). */
const LOOKAHEAD: Record<BotSkill, number> = { easy: 6, medium: 9, hard: 12 };
/** Share of the car's top speed a bot of each skill will use. */
const SPEED_CAP: Record<BotSkill, number> = {
  easy: 0.7,
  medium: 0.85,
  hard: 0.97,
};
/** Bots read this far ahead to slow for corners. */
const CORNER_PREVIEW = 30;

/** Index of the centerline point closest to `p` (linear scan, squared distance). */
function nearestIndex(line: readonly Vec2[], p: Vec2): number {
  let best = 0;
  let bestSq = Infinity;
  for (let i = 0; i < line.length; i++) {
    const sq = (line[i][0] - p[0]) ** 2 + (line[i][1] - p[1]) ** 2;
    if (sq < bestSq) {
      bestSq = sq;
      best = i;
    }
  }
  return best;
}

/**
 * Walks `distance` meters along the closed centerline from index `from`,
 * interpolating inside a segment. Falls back to the starting point itself if
 * `distance` exceeds the whole loop's length.
 */
function pointAhead(
  line: readonly Vec2[],
  from: number,
  distance: number,
): Vec2 {
  const n = line.length;
  let left = distance;
  let i = from;
  for (let k = 0; k < n; k++) {
    const a = line[i];
    const b = line[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len >= left)
      return [
        a[0] + ((b[0] - a[0]) * left) / len,
        a[1] + ((b[1] - a[1]) * left) / len,
      ];
    left -= len;
    i = (i + 1) % n;
  }
  return line[from];
}

/** Wraps an angle in radians into (-pi, pi]. */
function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/**
 * Heading in radians from one [x, z] point to another. 0 faces +z (south) and
 * it grows toward +x (east), matching the car yaw.
 */
const yawOf = (from: Vec2, to: Vec2) =>
  Math.atan2(to[0] - from[0], to[1] - from[1]);

/**
 * Pure pursuit along the centerline, slowing for the bend in view. Returns the
 * input for one tick: full throttle below the target speed, a proportional
 * brake (full at 5 m/s over) once more than 1 m/s over it, and coasting inside
 * that 1 m/s dead band. `steer` is clamped to -1..1.
 */
export function botInput(
  track: Track,
  spec: CarSpec,
  state: CarState,
  skill: BotSkill,
): CarInput {
  const line = track.centerline;
  const i = nearestIndex(line, state.position);
  // Aim point: the skill's lookahead plus a quarter second of travel, so faster
  // cars look farther ahead and do not oscillate across the line.
  const target = pointAhead(
    line,
    i,
    LOOKAHEAD[skill] + Math.max(0, state.speed) * 0.25,
  );
  const steer = Math.max(
    -1,
    Math.min(1, wrap(yawOf(state.position, target) - state.yaw) * 2.5),
  );

  // Turn radius the bend needs, from the heading change over the preview distance.
  const near = pointAhead(line, i, 2);
  const mid = pointAhead(line, i, CORNER_PREVIEW / 2);
  const far = pointAhead(line, i, CORNER_PREVIEW);
  const bend = Math.abs(wrap(yawOf(mid, far) - yawOf(near, mid))) + 1e-6;
  const radius = CORNER_PREVIEW / 2 / bend;
  // Speed at which the car can hold that radius, with a 20% safety margin.
  const cornerSpeed = spec.turnRate * spec.grip * radius * 0.8;
  const desired = Math.min(spec.topSpeed * SPEED_CAP[skill], cornerSpeed);

  if (state.speed < desired) return { throttle: 1, brake: 0, steer };
  if (state.speed > desired + 1)
    return {
      throttle: 0,
      brake: Math.min(1, (state.speed - desired) / 5),
      steer,
    };
  return { throttle: 0, brake: 0, steer };
}
