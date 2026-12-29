// Field goals: five kicks from further out each time, at uprights with a
// crossbar, with a crosswind to aim into. Pure and deterministic.
//
// Field space: x across (the posts at ±UPRIGHT_X), y up, z out from the
// goal line towards the kicker. Meters and seconds.

/** A point in field space: x across, y up, z out from the goal line. */
export type Vec3 = readonly [x: number, y: number, z: number];

/** The crossbar's height, meters. */
export const CROSSBAR_Y = 3.05;
/** Each upright's x either side of center (the posts are 5.64 m apart). */
export const UPRIGHT_X = 2.82;
/** The uprights' top, meters (used by the client scene). */
export const UPRIGHT_TOP = 9;
// Fixed launch angle, 38 degrees; power only sets the speed.
const LAUNCH = (38 * Math.PI) / 180;
// Gravity, m/s^2, and the simulation step, seconds.
const G = 9.81;
const DT = 1 / 120;
/** Launch speed range, m/s, from no power to full power. */
export const SPEED = [14, 30] as const;
/** The widest aim either side of straight, radians. */
export const AIM_LIMIT = 0.14;

/** The five kicks: how far out (m) and the wind across (m/s, + to +x). */
export const KICKS: readonly { distance: number; wind: number }[] = [
  { distance: 18, wind: 0 },
  { distance: 27, wind: 1.5 },
  { distance: 34, wind: -2 },
  { distance: 41, wind: 2.5 },
  { distance: 46, wind: -3 },
];

/** A kick's input: `aim` radians (clamped to AIM_LIMIT), `power` 0 to 1. */
export type Kick = { aim: number; power: number };
/** How a kick ended: through the posts above the bar, past a post, or under
 * the bar (including a ball that never reaches the goal line). */
export type Result = "good" | "wide-left" | "wide-right" | "short";

/** The result and the ball's path, sampled every fourth step (30 Hz) plus the
 * landing, for the client to animate. */
export type KickResult = { result: Result; frames: readonly Vec3[] };

// Non-finite input (NaN, Infinity) counts as 0.
const finite = (v: number) => (Number.isFinite(v) ? v : 0);

/** Kicks from `distance` out with `wind` across: integrates the flight (drag
 * free; the wind adds sideways acceleration of 0.6 x wind) and judges the ball
 * as it crosses the goal line. */
export function kick(distance: number, wind: number, input: Kick): KickResult {
  const aim = Math.max(-AIM_LIMIT, Math.min(AIM_LIMIT, finite(input.aim)));
  const power = Math.max(0, Math.min(1, finite(input.power)));
  const speed = SPEED[0] + (SPEED[1] - SPEED[0]) * power;
  const flat = Math.cos(LAUNCH) * speed;
  const b = {
    x: 0,
    y: 0,
    z: distance,
    vx: Math.sin(aim) * flat,
    vy: Math.sin(LAUNCH) * speed,
    vz: -Math.cos(aim) * flat,
  };
  const frames: Vec3[] = [];
  let k = 0;
  let result: Result | null = null;
  for (let t = 0; t < 6 && b.y >= 0; t += DT, k++) {
    if (k % 4 === 0) frames.push([b.x, b.y, b.z]);
    const z0 = b.z;
    // the wind pushes it across the longer it's in the air
    b.vx += wind * 0.6 * DT;
    b.vy -= G * DT;
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    b.z += b.vz * DT;
    if (result === null && z0 > 0 && b.z <= 0) {
      if (b.y < CROSSBAR_Y) result = "short";
      else if (b.x < -UPRIGHT_X) result = "wide-left";
      else if (b.x > UPRIGHT_X) result = "wide-right";
      else result = "good";
    }
  }
  frames.push([b.x, Math.max(0, b.y), b.z]);
  return { result: result ?? "short", frames };
}

/** A series in progress: one result per kick taken. */
export type Series = { results: readonly Result[] };
export const NEW_SERIES: Series = { results: [] };

/** Whether every kick in KICKS has been taken. */
export function seriesOver(s: Series): boolean {
  return s.results.length >= KICKS.length;
}

/** Kicks made so far. */
export function made(s: Series): number {
  return s.results.filter((r) => r === "good").length;
}

/** Records a kick's result; a finished series is unchanged. */
export function scoreKick(s: Series, r: KickResult): Series {
  return seriesOver(s) ? s : { results: [...s.results, r.result] };
}
