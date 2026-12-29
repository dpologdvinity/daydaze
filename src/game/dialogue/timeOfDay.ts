// Maps a city-clock hour onto the dialogue banks' TimeOfDay, so a line with
// `when: { time }` can play. Pure; the client reads the hour from the city
// clock and passes the result as `DialogueContext.time`.

import type { TimeOfDay } from "./types.ts";

/**
 * The part of the day for an hour of the city clock (0 up to 24, wrapping):
 * morning from 5, afternoon from 12, evening from 17, late-night from 21.
 */
export function timeOfDayAt(hour: number): TimeOfDay {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 21 || h < 5) return "late-night";
  if (h >= 17) return "evening";
  if (h >= 12) return "afternoon";
  return "morning";
}
