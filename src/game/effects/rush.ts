// Chemical rush sensory dilation, handling hazards, and overload risk when
// substances combine with high heat (docs/specs/2026-11-19-thrill-systems.md).
// Pure functions only: zero allocations inside useFrame via `writeRush` and
// `applyRushInput`. Adult-tier only — callers gate `factor` behind ADULT_OK.

import type { CarInput } from "../driving/car.ts";
import { SUBSTANCES, type Meters } from "./substances.ts";

// Clamps to 0..1; NaN and infinities become 0.
const clamp01 = (x: number) =>
  Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;

/** Max bullet-time dilation under cocaine/adrenaline rush (0.85x). */
const RUSH_TIMESCALE_MIN = 0.85;
/** Max FOV widening under cocaine/adrenaline rush (50° -> 75° tunnel view). */
const RUSH_FOV_MAX = 25;
/** Max steering angular-velocity boost under cocaine/adrenaline rush (+35%). */
const RUSH_STEER_BOOST = 0.35;
/** Max acceleration reduction under weed/chill (-25%). */
const WEED_ACCEL_DIP = 0.25;
/** Max camera damping reduction under weed/chill (slower, floatier settle). */
const WEED_CAMERA_DAMP_DIP = 0.45;
/** Substance level threshold where overload risk begins under high heat. */
const OVERLOAD_SUBSTANCE_FROM = 0.7;
/** Heat star threshold (out of 5) where overload risk begins. */
const OVERLOAD_HEAT_FROM = 3;

/** Derived chemical rush parameters for rendering, audio, camera, and driving. */
export type RushState = {
  /** Driving/perception timescale multiplier (1 normal, 0.85 bullet-time). */
  timescale: number;
  /** Extra camera FOV in degrees (0 normal, up to 25 tunnel rush; 0 calm). */
  fovDelta: number;
  /** Edge chromatic aberration strength, 0..1. */
  chroma: number;
  /** Steering turn-rate multiplier (1 normal, up to 1.35 twitchy). */
  steerScale: number;
  /** Throttle response multiplier (1 normal, down to 0.75 chilled). */
  accelScale: number;
  /** Camera damping multiplier (1 normal, down to 0.55 floatier). */
  cameraDamp: number;
  /** Subtle horizontal edge UV drift from hallucinogens (0 under calm). */
  roadShift: number;
  /** Phantom distant police siren intensity, 0..1. */
  sirenLevel: number;
  /** Extra neon color saturation bloom, 0..1. */
  saturationBoost: number;
  /** Combined high-substance + high-heat overload risk, 0..1. */
  overload: number;
  /** Gentle non-strobing tunnel darkening strength under overload, 0..0.5. */
  overloadFade: number;
};

/** Neutral baseline: identical to sober driving and rendering. */
export const NO_RUSH: Readonly<RushState> = {
  timescale: 1,
  fovDelta: 0,
  chroma: 0,
  steerScale: 1,
  accelScale: 1,
  cameraDamp: 1,
  roadShift: 0,
  sirenLevel: 0,
  saturationBoost: 0,
  overload: 0,
  overloadFade: 0,
};

/** Writes chemical rush parameters into `out` without allocating. */
export function writeRush(
  meters: Readonly<Meters>,
  heatStars: number,
  factor: number,
  calm: boolean,
  out: RushState,
): RushState {
  const f = clamp01(factor);
  if (f <= 0) {
    Object.assign(out, NO_RUSH);
    return out;
  }

  const c = clamp01(meters.cocaine.level) * f;
  const a = clamp01(Math.max(meters.acid.level, meters.trip.level)) * f;
  const h = clamp01(meters.high.level) * f;

  let peakSubstance = 0;
  for (const s of SUBSTANCES) {
    const level = clamp01(meters[s].level);
    if (level > peakSubstance) peakSubstance = level;
  }
  const stars = Number.isFinite(heatStars) ? Math.max(0, heatStars) : 0;
  const heatShare = clamp01(
    (stars - OVERLOAD_HEAT_FROM) / (5 - OVERLOAD_HEAT_FROM),
  );
  const subShare = clamp01(
    (peakSubstance - OVERLOAD_SUBSTANCE_FROM) / (1 - OVERLOAD_SUBSTANCE_FROM),
  );
  const overload = f > 0 ? clamp01(heatShare * subShare * f) : 0;

  out.timescale = 1 - (1 - RUSH_TIMESCALE_MIN) * c;
  out.fovDelta = calm ? 0 : RUSH_FOV_MAX * c;
  out.chroma = calm ? c * 0.5 : c;
  out.steerScale = 1 + RUSH_STEER_BOOST * c;
  out.accelScale = 1 - WEED_ACCEL_DIP * h;
  out.cameraDamp = 1 - WEED_CAMERA_DAMP_DIP * h;
  out.roadShift = calm ? 0 : a * 0.008;
  out.sirenLevel = a;
  out.saturationBoost = a * 0.4;
  out.overload = overload;
  // Gentle darkening tunnel (never strobing/flashing); capped lower under calm.
  out.overloadFade = calm ? overload * 0.3 : overload * 0.5;
  return out;
}

/** Pure allocating convenience wrapper around `writeRush`. */
export function computeRush(
  meters: Readonly<Meters>,
  heatStars: number,
  factor: number,
  calm: boolean,
): RushState {
  return writeRush(meters, heatStars, factor, calm, { ...NO_RUSH });
}

/** Copies `input` into `out` with rush throttle scaling applied (zero alloc). */
export function applyRushInput(
  input: Readonly<CarInput>,
  rush: Readonly<RushState>,
  out: CarInput,
): CarInput {
  out.throttle = clamp01(input.throttle * rush.accelScale);
  out.brake = clamp01(input.brake);
  out.steer = Number.isFinite(input.steer)
    ? Math.max(-1, Math.min(1, input.steer))
    : 0;
  return out;
}
