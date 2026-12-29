// The studio's client state: which instrument the panel picked and the last
// note played, so the scene can light the right one.
import { playInstrumentNote } from "../../../../audio/instrumentSynths.ts";
import type { Station } from "../../../../game/venues/outdoors/studio.ts";
import { createStore } from "../../shared/store.ts";

// A function, not a const: a typed const would narrow back to its literal.
const firstStation = (): Station => "piano";

/** The instrument picked on the panel (the scene picks the one you walk up
 * to), and the last note played, so the scene can light it. */
export const studio = createStore<{
  station: Station;
  last: { station: Station; note: number; at: number } | null;
}>({
  station: firstStation(),
  last: null,
});

/** Picks an instrument on the panel (no change, and no re-render, if it is already picked). */
export function pick(station: Station) {
  if (studio.get().station !== station) studio.set({ station });
}

/** Plays note 0..7 on the picked instrument and records it (with a `performance.now()` ms stamp) so the scene can light that instrument. */
export function play(note: number) {
  const { station } = studio.get();
  playInstrumentNote(station, note);
  studio.set({ last: { station, note, at: performance.now() } });
}
