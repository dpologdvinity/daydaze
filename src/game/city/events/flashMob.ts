// A flash mob in Downtown Plaza: strangers drop their bags and break into one
// dance, the crowd closes in, and it is over in ninety seconds. One mob in
// every 50-minute slot, at a different minute each time, on one of a few
// spots round the plaza. Pure and deterministic on the clock, so every player
// is offered, and sees, the same one.
import type { Vec2 } from "../../core/walk.ts";
import { secondsSince } from "../../core/clock.ts";
import { hash } from "../hash.ts";

/** Seconds in each slot; one mob forms somewhere inside every slot. */
export const FLASHMOB_SLOT = 3000;
/** Seconds from the first dancer's first step to the crowd dispersing. */
export const FLASHMOB_LENGTH = 90;
/** Dancers in the mob. */
export const FLASHMOB_DANCERS = 16;
/** Where the mob can form, as [x, z] meters: open paving in the plaza
 * (x -50..50, z 11..44), clear of the fountain's ring of benches (z 22..36
 * round x 0): west, south-middle and east of it. */
export const FLASHMOB_SPOTS: readonly Vec2[] = [
  [-26, 30],
  [0, 40],
  [26, 30],
];

/** Seconds into slot `slot` that its mob starts. */
export function flashMobOffset(slot: number): number {
  return Math.floor(hash(slot, 5.57) * (FLASHMOB_SLOT - FLASHMOB_LENGTH));
}

/** When slot `slot`'s mob starts, in clock seconds. */
export function flashMobStart(slot: number): number {
  return slot * FLASHMOB_SLOT + flashMobOffset(slot);
}

/** Seconds into the mob under way at `t`, or null when none is. */
export function flashMobInto(t: number): number | null {
  const slot = Math.floor(t / FLASHMOB_SLOT);
  const into = secondsSince(t, flashMobStart(slot));
  return into >= 0 && into < FLASHMOB_LENGTH ? into : null;
}

/** Seconds until the next mob; 0 while one is under way. */
export function nextFlashMobIn(t: number): number {
  const slot = Math.floor(t / FLASHMOB_SLOT);
  const start = flashMobStart(slot);
  if (t < start) return start - t;
  if (t < start + FLASHMOB_LENGTH) return 0;
  return flashMobStart(slot + 1) - t;
}

/** The plaza spot slot `slot`'s mob dances on. */
export function flashMobSpot(slot: number): Vec2 {
  const idx = Math.floor(hash(slot, 2.71) * FLASHMOB_SPOTS.length);
  return FLASHMOB_SPOTS[idx] ?? FLASHMOB_SPOTS[0];
}
