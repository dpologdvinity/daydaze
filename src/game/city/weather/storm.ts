// A storm over the city: now and then, for a few minutes, the sky goes
// thunderhead dark, the rain comes down hard and lightning flickers across the
// streets; riding it out under cover at Downtown Plaza pays Street XP. One
// chance per 3-hour slot, so a storm is rare, and a different minute each time.
// Pure and deterministic on the shared clock, so every player has the same
// storm, and the server can tell whether one was live. Besides the schedule
// this holds the storm's look and sound helpers: lightning flashes, thunder
// arrival tracking, light tinting and the rain bed's levels. Clock times are
// seconds on the shared game clock (src/game/core/clock.ts); colors are
// linear RGB triples in 0..1.
import type { Vec2 } from "../../core/walk.ts";
import { secondsSince } from "../../core/clock.ts";
import { hash, hash2 } from "../hash.ts";

/** Seconds in each slot; a storm breaks in some of them. */
export const STORM_SLOT = 10800;
/** Seconds from the first thunderhead to the clouds thinning. */
export const STORM_LENGTH = 240;
/** The share of slots that have a storm (about one in three). */
export const STORM_CHANCE = 0.3;
/** Seconds the weather takes to build up, and again to clear. */
export const STORM_RAMP = 20;
/** Where to ride it out, [x, z] meters: the middle of Downtown Plaza, under cover. */
export const STORM_SHELTER: Vec2 = [0, 28];

/** Whether slot `slot` has a storm. */
export function stormOccurs(slot: number): boolean {
  return hash(slot, 9.41) < STORM_CHANCE;
}

/** The first slot at or after `from` that has a storm. */
export function stormSlotFrom(from: number): number {
  let slot = from;
  while (!stormOccurs(slot)) slot++;
  return slot;
}

/** Seconds into slot `slot` that its storm starts. */
export function stormOffset(slot: number): number {
  return Math.floor(hash(slot, 3.77) * (STORM_SLOT - STORM_LENGTH));
}

/** When slot `slot`'s storm starts, in clock seconds. */
export function stormStart(slot: number): number {
  return slot * STORM_SLOT + stormOffset(slot);
}

/** Seconds into the storm under way at `t`, or null when none is. */
export function stormInto(t: number): number | null {
  const slot = Math.floor(t / STORM_SLOT);
  if (!stormOccurs(slot)) return null;
  const into = secondsSince(t, stormStart(slot));
  return into >= 0 && into < STORM_LENGTH ? into : null;
}

/** Seconds until the next storm; 0 while one is under way. */
export function nextStormIn(t: number): number {
  const slot = Math.floor(t / STORM_SLOT);
  if (stormOccurs(slot)) {
    const start = stormStart(slot);
    if (t < start) return start - t;
    if (t < start + STORM_LENGTH) return 0;
  }
  return stormStart(stormSlotFrom(slot + 1)) - t;
}

/** How hard the storm is at clock time `t`: 0 outside it, rising linearly to
 * 1 over STORM_RAMP seconds and falling linearly back over the last STORM_RAMP. */
export function stormStrength(t: number): number {
  const into = stormInto(t);
  if (into === null) return 0;
  const k = Math.min(into, STORM_LENGTH - into) / STORM_RAMP;
  return Math.min(1, Math.max(0, k));
}

/** Seconds in one lightning window; each may hold one double flash. */
const FLASH_WINDOW = 6;

/** Linear storm mist color that fog and horizon settle toward at full storm. */
export const STORM_FOG_COLOR: readonly [number, number, number] = [
  0.04, 0.055, 0.085,
];
/** Linear cool desaturated storm sunlight color. */
export const STORM_SUN_COLOR: readonly [number, number, number] = [
  0.58, 0.66, 0.78,
];
/** Linear hemisphere sky color during a full thunderstorm. */
export const STORM_HEMI_SKY: readonly [number, number, number] = [
  0.22, 0.28, 0.38,
];
/** Linear hemisphere ground bounce color during a full thunderstorm. */
export const STORM_HEMI_GROUND: readonly [number, number, number] = [
  0.09, 0.11, 0.15,
];

/** The lightning window index for clock time `t` (windows are FLASH_WINDOW
 * seconds long and numbered from clock zero). Lightning is independent of
 * stormInto: callers scale it by stormStrength. */
export function lightningWindow(t: number): number {
  return Math.floor(t / FLASH_WINDOW);
}

/** One lightning strike and when its thunder reaches the player. */
export type StormStrike = {
  /** Clock time (s) of the main flash. */
  at: number;
  /** Clock time (s) when the thunder clap arrives after its distance delay. */
  thunderAt: number;
  /** Relative strength 0.55..1 (scales thunder crack and rumble loudness). */
  strength: number;
};

/** Whether window `window` contains a strike (about 55% do), and its timing
 * and strength. The flash lands in the first 4 s of the window; the thunder
 * follows 0.35 to 2.2 s later. Must use the same hashes as `lightningAt`. */
export function stormStrike(window: number): StormStrike | null {
  if (hash2(window, 6.02) > 0.55) return null;
  const at = window * FLASH_WINDOW + hash2(window, 1.9) * 4;
  const delay = 0.35 + 1.85 * hash2(window, 8.71);
  const strength = 0.55 + 0.45 * hash2(window, 4.13);
  return { at, thunderAt: at + delay, strength };
}

/**
 * The lightning at clock time `t`, 0..1: some windows hold a flash, a bright
 * strike (fading over 0.12 s) with a weaker echo (peak 0.6, from 0.25 s to
 * 0.5 s after the strike). Pure on the clock (so everyone
 * sees the same strike) and allocation-free, as the scene reads it each frame.
 */
export function lightningAt(t: number): number {
  const window = lightningWindow(t);
  if (hash2(window, 6.02) > 0.55) return 0;
  const at = secondsSince(t, window * FLASH_WINDOW + hash2(window, 1.9) * 4);
  if (at < 0) return 0;
  if (at < 0.12) return 1 - at / 0.12;
  if (at >= 0.25 && at < 0.5) return 0.6 * (1 - (at - 0.25) / 0.25);
  return 0;
}

/** Reusable, zero-allocation state for tracking upcoming thunder strikes. */
export type ThunderTracker = {
  /** Clock time at mount (s); strikes whose thunder arrived earlier are skipped. */
  nextAfter: number;
  /** Latest window already inspected (no re-reads between window boundaries). */
  checkedWindow: number;
  /** Cached thunder arrival time (s) for the upcoming strike, or Infinity. */
  pendingAt: number;
  /** Cached strength (0.55..1) for the upcoming strike. */
  pendingStrength: number;
};

/**
 * Creates a thunder tracker anchored at clock time `t`: strikes whose thunder
 * already arrived at or before `t` are skipped, while a future strike still
 * inside the current window will play on time.
 */
export function createThunderTracker(t: number): ThunderTracker {
  const tracker: ThunderTracker = {
    nextAfter: t,
    checkedWindow: lightningWindow(t) - 2,
    pendingAt: Infinity,
    pendingStrength: 0,
  };
  advanceThunderWindow(tracker, t);
  return tracker;
}

/**
 * Scans forward window by window up to the one containing `t`, caching the
 * first strike whose thunder is due after `tracker.nextAfter` in
 * pendingAt/pendingStrength. It starts at most two windows (12 s) back, which
 * covers the longest flash-to-thunder wait, and stops at the first strike
 * found, so a poll between strikes does no work.
 */
function advanceThunderWindow(tracker: ThunderTracker, t: number): void {
  const now = lightningWindow(t);
  if (tracker.checkedWindow < now - 2) {
    tracker.checkedWindow = now - 2;
    tracker.pendingAt = Infinity;
  }
  while (tracker.pendingAt === Infinity && tracker.checkedWindow < now) {
    const w = tracker.checkedWindow + 1;
    tracker.checkedWindow = w;
    const strike = stormStrike(w);
    if (strike && strike.thunderAt > tracker.nextAfter) {
      tracker.pendingAt = strike.thunderAt;
      tracker.pendingStrength = strike.strength;
    }
  }
}

/**
 * Polls `tracker` at clock time `t` with zero allocations while waiting
 * between strikes. Returns the strike strength (0.55..1) once when thunder
 * arrives, or 0 otherwise. If the clock runs backward by more than a second
 * or jumps forward past the scan range, the tracker re-anchors at `t` instead.
 */
export function pollThunder(tracker: ThunderTracker, t: number): number {
  const now = lightningWindow(t);
  if (t < tracker.nextAfter - 1) {
    tracker.nextAfter = t;
    tracker.checkedWindow = now - 2;
    tracker.pendingAt = Infinity;
    tracker.pendingStrength = 0;
  } else if (tracker.checkedWindow < now - 2) {
    // Forward clock jump: drop any stale cached strike before advancing.
    tracker.nextAfter = t;
    tracker.checkedWindow = now - 2;
    tracker.pendingAt = Infinity;
    tracker.pendingStrength = 0;
  }
  if (tracker.pendingAt === Infinity) {
    advanceThunderWindow(tracker, t);
  }
  if (t < tracker.pendingAt) return 0;
  const strength = tracker.pendingStrength;
  tracker.pendingAt = Infinity;
  tracker.pendingStrength = 0;
  advanceThunderWindow(tracker, t);
  return strength;
}

/** Linearly mixes color `base` toward `target` by clamped `amount` (0..1),
 * writing into and returning `out` so a frame loop can reuse one array. */
export function stormTint(
  base: readonly [number, number, number],
  target: readonly [number, number, number],
  amount: number,
  out: [number, number, number] = [0, 0, 0],
): [number, number, number] {
  const k = Math.max(0, Math.min(1, amount));
  const inv = 1 - k;
  out[0] = base[0] * inv + target[0] * k;
  out[1] = base[1] * inv + target[1] * k;
  out[2] = base[2] * inv + target[2] * k;
  return out;
}

/** Directional sun multiplier for rain (0..1) and whether it is a
 * thunderstorm: 1 when dry, down to 0.52 in full rain, 0.12 in a full storm. */
export function stormSunFactor(rain: number, isStorm: boolean): number {
  const r = Math.max(0, Math.min(1, rain));
  return 1 - (isStorm ? 0.88 : 0.48) * r;
}

/** Hemisphere light multiplier for rain (0..1) and storm intensity (0..1). */
export function stormHemiFactor(rain: number, storm: number): number {
  const r = Math.max(0, Math.min(1, rain));
  const s = Math.max(0, Math.min(1, storm));
  return (1 - 0.18 * r) * (1 - 0.5 * s);
}

/** Target gains (0..1) and filter cutoffs (Hz) for the procedural rain hiss and
 * wind bed, from rain and storm intensity (0..1). Sheltered (indoors or under
 * cover) muffles the gains and lowers the cutoffs. */
export function rainAudioLevels(
  rain: number,
  storm: number,
  sheltered = false,
): { hiss: number; hissFreq: number; wind: number; windFreq: number } {
  const r = Math.max(0, Math.min(1, rain));
  const s = Math.max(0, Math.min(1, storm));
  const muffle = sheltered ? 0.28 : 1;
  return {
    hiss: r * (0.045 + 0.055 * s) * muffle,
    hissFreq: (sheltered ? 1100 : 2100) + (sheltered ? 500 : 1900) * s,
    wind: r * (0.015 + 0.075 * s) * muffle,
    windFreq: (sheltered ? 170 : 240) + (sheltered ? 110 : 220) * s,
  };
}

/**
 * Target gain (0..1) for the looped recorded city-rain bed. Scales with rain
 * and storm intensity and drops sharply under shelter while staying silent when
 * rain is zero.
 */
export function recordedRainLevel(
  rain: number,
  storm: number,
  sheltered = false,
): number {
  const r = Math.max(0, Math.min(1, rain));
  if (r <= 0) return 0;
  const s = Math.max(0, Math.min(1, storm));
  const muffle = sheltered ? 0.35 : 1;
  return r * (0.28 + 0.22 * s) * muffle;
}

/**
 * Picks which recorded thunder clip matches a strike strength: 0 for mid or
 * distant rumbles (strength under 0.8), 1 for heavier close claps.
 */
export function thunderVariant(strength: number): 0 | 1 {
  return strength >= 0.8 ? 1 : 0;
}
