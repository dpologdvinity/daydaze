// Plays a street note (streetNote.ts) on a peer's walker: the same knock the
// sender ran, from the moment it happened, on the shared clock.

import { knock, type StreetState } from "./streetKnocks.ts";
import { streetFresh, type StreetNote } from "./streetNote.ts";

/**
 * Plays a walker note on her street state `s` at `now`: the same knock the
 * sender ran, from the moment it happened. Says whether it landed (not for a
 * car note, a stale one, a hit too slow to matter, or a walker already
 * knocked down since).
 */
export function replayWalker(
  s: StreetState,
  note: StreetNote,
  now: number,
): boolean {
  if (note.k !== "walker" || !streetFresh(note, now)) return false;
  // a later knock stands; a later stare or dodge gives way to the fall
  if (s.ev?.kind === "knock" && s.ev.at > note.t) return false;
  knock(s, note.t, note.speed, Math.sin(note.dir), Math.cos(note.dir));
  return s.ev?.kind === "knock" && s.ev.at === note.t;
}
