// A storm over the city: now and then, for a few minutes, the sky goes
// thunderhead dark, the rain comes down hard and lightning flickers across the
// streets; riding it out under cover at Downtown Plaza pays Street XP. One
// chance per 3-hour slot, so a storm is rare, and a different minute each time.
// Pure and deterministic on the shared clock, so every player has the same
// storm, and the server can tell whether one was live.
import type { Vec2 } from "../world/walk.ts";
import { secondsSince } from "../core/clock.ts";
import { hash, hash2 } from "./hash.ts";

/** Seconds in each slot; a storm breaks in some of them. */
export const STORM_SLOT = 10800;
/** Seconds from the first thunderhead to the clouds thinning. */
export const STORM_LENGTH = 240;
/** The share of slots that have a storm (about one in three). */
export const STORM_CHANCE = 0.3;
/** Seconds the weather takes to build up, and again to clear. */
export const STORM_RAMP = 20;
/** Where to ride it out: the middle of Downtown Plaza, under cover. */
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

/** How hard the storm is at clock time `t`: 0 outside it, building to 1 over
 * STORM_RAMP seconds and easing back down over the last STORM_RAMP. */
export function stormStrength(t: number): number {
  const into = stormInto(t);
  if (into === null) return 0;
  const k = Math.min(into, STORM_LENGTH - into) / STORM_RAMP;
  return Math.min(1, Math.max(0, k));
}

/** Seconds in one lightning window; each may hold one double flash. */
const FLASH_WINDOW = 6;

/**
 * The lightning at clock time `t`, 0..1: some windows hold a flash, a bright
 * strike with a weaker echo a moment later. Pure on the clock (so everyone
 * sees the same strike) and allocation-free, as the scene reads it each frame.
 */
export function lightningAt(t: number): number {
  const window = Math.floor(t / FLASH_WINDOW);
  if (hash2(window, 6.02) > 0.55) return 0;
  const at = secondsSince(t, window * FLASH_WINDOW + hash2(window, 1.9) * 4);
  if (at < 0) return 0;
  if (at < 0.12) return 1 - at / 0.12;
  if (at >= 0.25 && at < 0.5) return 0.6 * (1 - (at - 0.25) / 0.25);
  return 0;
}
