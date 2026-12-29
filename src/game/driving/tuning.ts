// Car tuning: engine, grip and nitrous levels as modifiers on a CarSpec. An
// untuned car gets its own spec back, so stepCar is unchanged for it. Pure.
// Levels are saved per car, so every number from a save goes through
// cleanTuning. Used by the garage/upgrade UI and the drive loop.
import type { CarSpec } from "./car.ts";

/** The three parts a car can be upgraded in. */
export type TunePart = "engine" | "grip" | "nitrous";
/** Level (0..MAX_TUNE_LEVEL) of each part; 0 is stock. */
export type Tuning = { engine: number; grip: number; nitrous: number };
/** Nitrous tank, in seconds of burn left. */
export type NitrousState = { fuel: number };

/** The highest level any part reaches. */
export const MAX_TUNE_LEVEL = 5;
/** A stock car: no upgrades. */
export const UNTUNED: Tuning = { engine: 0, grip: 0, nitrous: 0 };

/** XP an upgrade is worth (feeds Street). Data for the progression wiring. */
export const TUNE_XP = { upgrade: 20 } as const;

/** Engine level: +3% top speed and +6% acceleration per level (multiplicative on the spec). */
const ENGINE_SPEED_PER_LEVEL = 0.03;
const ENGINE_ACCEL_PER_LEVEL = 0.06;
/** Grip level: +0.03 added to the spec's 0..1 grip per level, capped at 1. */
const GRIP_PER_LEVEL = 0.03;
/** Tank at nitrous level n: 1.5 s plus 1 s per level (0 with no part). */
const NITROUS_BASE_SECONDS = 1.5;
const NITROUS_SECONDS_PER_LEVEL = 1;
const NITROUS_REFILL_PER_SECOND = 0.25; // of a second of burn per second
/** While nitrous burns: acceleration x1.5 and top speed x1.15. */
const BOOST_ACCEL = 1.5;
const BOOST_TOP_SPEED = 1.15;
/** Price in coins of level 1; level n costs n times this. */
const COST_BASE: Record<TunePart, number> = {
  engine: 150,
  grip: 100,
  nitrous: 200,
};

/** Coins to buy `nextLevel` (1-based) of a part. */
export function tuneCost(part: TunePart, nextLevel: number): number {
  return COST_BASE[part] * nextLevel;
}

/** A whole level clamped to 0..MAX_TUNE_LEVEL; anything non-numeric is 0. */
function level(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(MAX_TUNE_LEVEL, Math.max(0, Math.floor(value)))
    : 0;
}

/** Validates untrusted (saved) tuning: whole levels clamped to 0..MAX_TUNE_LEVEL. */
export function cleanTuning(raw: unknown): Tuning {
  if (typeof raw !== "object" || raw === null) return { ...UNTUNED };
  const r: Record<string, unknown> = { ...raw };
  return {
    engine: level(r.engine),
    grip: level(r.grip),
    nitrous: level(r.nitrous),
  };
}

/** The spec with tuning applied; the same object when nothing is tuned. */
export function tunedSpec(spec: CarSpec, tuning: Tuning): CarSpec {
  const { engine, grip } = cleanTuning(tuning);
  if (engine === 0 && grip === 0) return spec;
  return {
    ...spec,
    topSpeed: spec.topSpeed * (1 + ENGINE_SPEED_PER_LEVEL * engine),
    accel: spec.accel * (1 + ENGINE_ACCEL_PER_LEVEL * engine),
    grip: Math.min(1, spec.grip + GRIP_PER_LEVEL * grip),
  };
}

/**
 * The outcome of buying an upgrade: the new tuning, the coins left and the XP
 * earned, or why it failed (`maxed`: already at MAX_TUNE_LEVEL; `poor`: not
 * enough coins).
 */
export type UpgradeResult =
  | { ok: true; tuning: Tuning; coins: number; xp: number }
  | { ok: false; reason: "maxed" | "poor" };

/** Buys the next level of a part. Inputs are not mutated. */
export function upgrade(
  tuning: Tuning,
  part: TunePart,
  coins: number,
): UpgradeResult {
  const t = cleanTuning(tuning);
  if (t[part] >= MAX_TUNE_LEVEL) return { ok: false, reason: "maxed" };
  const cost = tuneCost(part, t[part] + 1);
  if (!(coins >= cost)) return { ok: false, reason: "poor" };
  return {
    ok: true,
    tuning: { ...t, [part]: t[part] + 1 },
    coins: coins - cost,
    xp: TUNE_XP.upgrade,
  };
}

/** Full tank in seconds of burn; 0 without the nitrous part. */
export function nitrousSeconds(tuning: Tuning): number {
  const n = cleanTuning(tuning).nitrous;
  return n === 0 ? 0 : NITROUS_BASE_SECONDS + NITROUS_SECONDS_PER_LEVEL * n;
}

/**
 * One frame of tank (`dt` in seconds): burns while pressed and not empty,
 * refills slowly (a quarter second of burn per second) otherwise. With no
 * nitrous part or a non-positive `dt` it only clamps the fuel. `burning` says
 * whether the boost applies this frame.
 */
export function stepNitrous(
  tuning: Tuning,
  state: NitrousState,
  pressed: boolean,
  dt: number,
): { fuel: number; burning: boolean } {
  const full = nitrousSeconds(tuning);
  const fuel = Math.min(full, Math.max(0, state.fuel));
  if (full === 0 || !(dt > 0)) return { fuel, burning: false };
  if (pressed && fuel > 0)
    return { fuel: Math.max(0, fuel - dt), burning: true };
  if (pressed) return { fuel: 0, burning: false };
  return {
    fuel: Math.min(full, fuel + NITROUS_REFILL_PER_SECOND * dt),
    burning: false,
  };
}

/** The spec to pass stepCar while nitrous burns (see BOOST_*); the same object when it doesn't. */
export function boostedSpec(spec: CarSpec, burning: boolean): CarSpec {
  if (!burning) return spec;
  return {
    ...spec,
    accel: spec.accel * BOOST_ACCEL,
    topSpeed: spec.topSpeed * BOOST_TOP_SPEED,
  };
}
