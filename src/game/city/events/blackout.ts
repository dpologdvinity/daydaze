// A citywide blackout after dark: the grid fails, signs, windows and street
// lamps go dark, and a few emergency lights flicker blue-white until the
// power comes back; lending a hand at the substation pays Street XP. At most
// one a night in about one night in five, in the small hours (the slot is one
// UTC day, and the blackout starts between 3 and 8 hours into it, which is
// 22:00 to 04:00 New York time depending on daylight saving). Pure and
// deterministic on the shared clock, so every player has the same outage.
// Clock times are seconds on the shared game clock (src/game/core/clock.ts).
import type { Vec2 } from "../../core/walk.ts";
import { secondsSince } from "../../core/clock.ts";
import { hash, hash2 } from "../hash.ts";

/** Seconds in each slot: one UTC day. */
export const BLACKOUT_SLOT = 86400;
/** Seconds the power stays out, from the first flicker to the lights back. */
export const BLACKOUT_LENGTH = 300;
/** The share of nights that have a blackout. */
export const BLACKOUT_CHANCE = 0.2;
/** Seconds the grid takes to sag at the start and to come back at the end. */
export const BLACKOUT_RAMP = 8;
/** The lowest the power falls: the city is dark, not invisible. */
export const BLACKOUT_FLOOR = 0.06;
/** Where the crews work: the substation by Downtown Plaza's east edge, [x, z] meters. */
export const SUBSTATION: Vec2 = [44, 14];
/** Seconds into the slot the earliest blackout may start (3 h) and the span
 * its start is spread over (5 h). */
const EARLIEST = 3 * 3600;
const SPREAD = 5 * 3600 - BLACKOUT_LENGTH;

/** Whether slot `slot` has a blackout. */
export function blackoutOccurs(slot: number): boolean {
  return hash(slot, 7.19) < BLACKOUT_CHANCE;
}

/** The first slot at or after `from` that has a blackout. */
export function blackoutSlotFrom(from: number): number {
  let slot = from;
  while (!blackoutOccurs(slot)) slot++;
  return slot;
}

/** Seconds into slot `slot` that its blackout starts. */
export function blackoutOffset(slot: number): number {
  return EARLIEST + Math.floor(hash(slot, 2.33) * SPREAD);
}

/** When slot `slot`'s blackout starts, in clock seconds. */
export function blackoutStart(slot: number): number {
  return slot * BLACKOUT_SLOT + blackoutOffset(slot);
}

/** Seconds into the blackout under way at `t`, or null when none is. */
export function blackoutInto(t: number): number | null {
  const slot = Math.floor(t / BLACKOUT_SLOT);
  if (!blackoutOccurs(slot)) return null;
  const into = secondsSince(t, blackoutStart(slot));
  return into >= 0 && into < BLACKOUT_LENGTH ? into : null;
}

/** Seconds until the next blackout; 0 while one is under way. */
export function nextBlackoutIn(t: number): number {
  const slot = Math.floor(t / BLACKOUT_SLOT);
  if (blackoutOccurs(slot)) {
    const start = blackoutStart(slot);
    if (t < start) return start - t;
    if (t < start + BLACKOUT_LENGTH) return 0;
  }
  return blackoutStart(blackoutSlotFrom(slot + 1)) - t;
}

/**
 * The share of the city's power at clock time `t`: 1 normally, sagging to
 * BLACKOUT_FLOOR over BLACKOUT_RAMP seconds, then climbing back in the last
 * BLACKOUT_RAMP. It scales lit things only (signs, windows, lamps); the sky
 * and fog follow the hour, not the grid.
 */
export function blackoutPower(t: number): number {
  const into = blackoutInto(t);
  if (into === null) return 1;
  const k = Math.min(1, Math.min(into, BLACKOUT_LENGTH - into) / BLACKOUT_RAMP);
  return 1 - (1 - BLACKOUT_FLOOR) * k;
}

/** Seconds in one emergency-light flicker step. */
const FLICKER_STEP = 0.18;

/**
 * How bright the emergency lights are at time `t`, 0.4..1: a stuttering
 * flicker, pure and allocation-free (the scene reads it every frame).
 */
export function emergencyFlicker(t: number): number {
  return 0.4 + 0.6 * hash2(Math.floor(t / FLICKER_STEP), 4.61);
}
