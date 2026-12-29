// A celebrity sighting in Downtown Plaza: a star strolls across the square,
// word spreads, and a crowd of fans closes in for a photo while she stops to
// wave. One sighting in every hour-long slot, at a different minute each
// time, on one of two short routes. Pure and deterministic on the clock, so
// every player finds her in the same place.
import type { Vec2 } from "../../core/walk.ts";
import { secondsSince } from "../../core/clock.ts";
import { hash } from "../hash.ts";

/** Seconds in each slot; one sighting happens somewhere inside every slot. */
export const CELEBRITY_SLOT = 3600;
/** Seconds from the star appearing to her slipping away. */
export const CELEBRITY_LENGTH = 150;
/** Fans who gather round her (spawned by the client crowd). */
export const CELEBRITY_FANS = 14;
/** Seconds she spends strolling before she stops to greet the crowd. */
export const CELEBRITY_WALK = 50;
/** The routes across the plaza (x -50..50, z 11..44), clear of the fountain's
 * benches, each a [start, end] pair of [x, z] meters: the first runs west to
 * east along the north side (z 18), the second east to west along the south
 * side (z 40). She walks the whole way in CELEBRITY_WALK seconds. */
export const CELEBRITY_ROUTES: readonly (readonly [Vec2, Vec2])[] = [
  [
    [-30, 18],
    [30, 18],
  ],
  [
    [30, 40],
    [-30, 40],
  ],
];

/** Seconds into slot `slot` that its sighting starts. */
export function celebrityOffset(slot: number): number {
  return Math.floor(hash(slot, 6.13) * (CELEBRITY_SLOT - CELEBRITY_LENGTH));
}

/** When slot `slot`'s sighting starts, in clock seconds. */
export function celebrityStart(slot: number): number {
  return slot * CELEBRITY_SLOT + celebrityOffset(slot);
}

/** Seconds into the sighting under way at `t`, or null when none is. */
export function celebrityInto(t: number): number | null {
  const slot = Math.floor(t / CELEBRITY_SLOT);
  const into = secondsSince(t, celebrityStart(slot));
  return into >= 0 && into < CELEBRITY_LENGTH ? into : null;
}

/** Seconds until the next sighting; 0 while one is under way. */
export function nextCelebrityIn(t: number): number {
  const slot = Math.floor(t / CELEBRITY_SLOT);
  const start = celebrityStart(slot);
  if (t < start) return start - t;
  if (t < start + CELEBRITY_LENGTH) return 0;
  return celebrityStart(slot + 1) - t;
}

/** Where the star is `into` seconds into slot `slot`'s sighting, as [x, z]
 * meters: walking her route (picked per slot), then standing at its end once
 * CELEBRITY_WALK has passed. Fills and returns `out`, so a frame loop can
 * reuse one. */
export function celebrityWhere(
  slot: number,
  into: number,
  out: [number, number] = [0, 0],
): [number, number] {
  const idx = Math.floor(hash(slot, 4.4) * CELEBRITY_ROUTES.length);
  const [from, to] = CELEBRITY_ROUTES[idx] ?? CELEBRITY_ROUTES[0];
  const k = Math.min(1, Math.max(0, into / CELEBRITY_WALK));
  out[0] = from[0] + (to[0] - from[0]) * k;
  out[1] = from[1] + (to[1] - from[1]) * k;
  return out;
}
