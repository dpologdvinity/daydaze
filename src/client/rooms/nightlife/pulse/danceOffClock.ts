// The dance-off clock Pulse's sign and banner share: the real one, or, with
// `?danceoff=<s>`, held `s` seconds into a dance-off until the player first
// dances, so a test or screenshot can never miss the window. Used by
// ./DanceOffSign.tsx and ./DanceOffHud.tsx (and the dev panel's skip button).

import { DANCE_OFF_EVERY } from "../../../../game/events/danceOff.ts";
import {
  heldClock,
  toNextStart,
  wallSeconds,
  type EventClock,
} from "../../../../game/core/clock.ts";
import { locationSearch } from "../../../flags.ts";

// Node tests import this with no `location` global: read it only when present.
// `?danceoff=<s>` is the preview offset in seconds; an absent flag is NaN
// (real clock). Note an empty `?danceoff=` parses as 0 (a preview at the start).
const PREVIEW = Number(
  new URLSearchParams(locationSearch()).get("danceoff") ?? Number.NaN,
);
// The held preview clock, or null to use the wall clock.
const clock: EventClock | null = Number.isFinite(PREVIEW)
  ? heldClock(DANCE_OFF_EVERY, PREVIEW)
  : null;

/** A dev panel skip, seconds (0 outside development). */
let skew = 0;

/** The dance-off clock, seconds. */
export function danceOffClock(): number {
  return (clock ? clock.read() : wallSeconds()) + skew;
}

/** Dev panel: skip to the start of the next dance-off. */
export function devStartDanceOff(): void {
  skew += toNextStart(danceOffClock(), DANCE_OFF_EVERY);
}

/** The player started dancing: a held preview clock runs on from here. */
export function releaseDanceOffClock(): void {
  clock?.release();
}
