// The Pride parade along the Beachside boardwalk: every hour and a half a line
// of floats rolls from the west end to the east, dancers aboard. Pure and
// deterministic on the clock, so every player sees the same parade.
import { DECK_LANE_Z } from "../buildings/boardwalk.ts";

/** Seconds from one parade's start to the next (90 minutes). */
export const PARADE_EVERY = 5400;
/** Meters a second the floats roll at. */
export const PARADE_SPEED = 5;
/** World x (meters, +x east) where the floats start and finish. */
export const PARADE_FROM = -330;
export const PARADE_TO = 330;
/** Meters between neighboring floats (each starts this much behind the last). */
export const FLOAT_GAP = 22;
/** Floats in the parade. */
export const FLOATS = 4;
/** World z (meters) the parade keeps to: the middle of the open deck, clear of the storefronts and carts. */
export const PARADE_Z = DECK_LANE_Z;
/** Seconds from the first float's start to the last float's finish. */
export const PARADE_SECONDS =
  (PARADE_TO - PARADE_FROM + FLOAT_GAP * (FLOATS - 1)) / PARADE_SPEED;

/** Seconds since the current parade cycle began, 0..PARADE_EVERY (also right for negative `t`). */
function into(t: number): number {
  return ((t % PARADE_EVERY) + PARADE_EVERY) % PARADE_EVERY;
}

/** Whether any float is still out at clock time `t`. */
export function paradeOn(t: number): boolean {
  return into(t) < PARADE_SECONDS;
}

/** Float `k`'s x (meters) along the boardwalk at `t` (k = 0 is the lead float,
 * which starts first), or null when it's not out (still waiting to set off,
 * or finished). */
export function floatX(t: number, k: number): number | null {
  const x = PARADE_FROM + (into(t) * PARADE_SPEED - k * FLOAT_GAP);
  return x >= PARADE_FROM && x <= PARADE_TO ? x : null;
}

/** Seconds until the next parade sets off; 0 while one is on. */
export function nextParadeIn(t: number): number {
  return paradeOn(t) ? 0 : PARADE_EVERY - into(t);
}

/** The lead float (index 0) tows the Meshy celestial float (a 7 m long, 2.97 m
 * wide, 4.26 m tall platform with two golden crescents) on a short hitch.
 * `x` is its center relative to the truck's center, negative being behind
 * (west of) it: the truck is 6 m long (its tail at -3), then a 0.5 m drawbar
 * (`hitch` runs from -3 to -3.5), then the 7 m float centered at -7. The pair
 * stays on the one straight lane, so there is no turn to swing the trailer
 * wide. `carriedBy` is the index of the float that tows it. */
export const TOWED_FLOAT = {
  carriedBy: 0,
  model: "fairground-pride-celestial-float",
  x: -7,
  size: { width: 7, depth: 2.97, height: 4.26 },
  hitch: { from: -3, to: -3.5 },
} as const;
