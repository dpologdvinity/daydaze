// The Pride parade along the Beachside boardwalk: every hour and a half a line
// of floats rolls from the west end to the east, dancers aboard. Pure and
// deterministic on the clock, so every player sees the same parade.
import { DECK_LANE_Z } from "../buildings/boardwalk.ts";

export const PARADE_EVERY = 5400;
/** Meters a second the floats roll at. */
export const PARADE_SPEED = 5;
/** Where the floats start and finish, and their gap. */
export const PARADE_FROM = -330;
export const PARADE_TO = 330;
export const FLOAT_GAP = 22;
export const FLOATS = 4;
/** The parade keeps to the middle of the open deck, clear of the storefronts and carts. */
export const PARADE_Z = DECK_LANE_Z;
/** Seconds from the first float's start to the last float's finish. */
export const PARADE_SECONDS =
  (PARADE_TO - PARADE_FROM + FLOAT_GAP * (FLOATS - 1)) / PARADE_SPEED;

function into(t: number): number {
  return ((t % PARADE_EVERY) + PARADE_EVERY) % PARADE_EVERY;
}

export function paradeOn(t: number): boolean {
  return into(t) < PARADE_SECONDS;
}

/** Each float's x along the boardwalk at `t`, or null when it's not out
 * (still waiting to set off, or finished). */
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
 * `x` is its center behind the truck's center: the truck is 6 m long (its tail
 * at -3), then a 0.5 m drawbar. The pair stays on the one straight lane, so
 * there is no turn to swing the trailer wide. */
export const TOWED_FLOAT = {
  carriedBy: 0,
  model: "fairground-pride-celestial-float",
  x: -7,
  size: { width: 7, depth: 2.97, height: 4.26 },
  hitch: { from: -3, to: -3.5 },
} as const;
