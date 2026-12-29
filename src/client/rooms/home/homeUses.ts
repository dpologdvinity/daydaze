// What is switched off in the apartment, what she carries and the doll's clip
// while she uses a piece. Lives in memory, not the save: every light is back on next visit.
// Same shape as the work clips (shared/game3d/workClip.ts): a store, a timer
// that hands the doll back, and a hook the room calls once.

import type { GameClipId } from "../../../game/dance/moves.ts";
import { toggled } from "../../../game/home/uses.ts";
import { useGameClip } from "../shared/game3d/gameClip.ts";
import { createStore } from "../shared/store.ts";

/** The apartment's in-memory use state, shared by the 3D scene and the HUD. */
export const homeUse = createStore<{
  /** Keys (`pieceKey`) of the lights and screens switched off. */
  off: readonly string[];
  /** The clip she plays now, if any. */
  clip: GameClipId | null;
  /** How many times each use has run, to take items in turn. */
  counts: { snack: number; meal: number; wash: number };
}>({ off: [], clip: null, counts: { snack: 0, meal: 0, wash: 0 } });

/** The piece she carries, by `pieceKey`, or null. Its own store so the player
 * controller re-renders on a pick-up, not on every switch. Memory only. */
export const carrying = createStore<{ key: string | null }>({ key: null });

/** Flips a piece on or off. */
export function flip(key: string): void {
  homeUse.set({ off: toggled(homeUse.get().off, key) });
}

/** Counts clips started; a clip's timer only clears its own. */
let clipTicket = 0;

/** Plays `clip` for `seconds`, then hands the doll back unless a newer clip
 * (even the same one) has started since. */
export function playClip(clip: GameClipId, seconds: number): void {
  const mine = ++clipTicket;
  homeUse.set({ clip });
  setTimeout(() => {
    if (clipTicket === mine) homeUse.set({ clip: null });
  }, seconds * 1000);
}

/** Puts everything back as it was: lights on, no clip, any timer void. */
export function resetHome(): void {
  clipTicket++;
  homeUse.set({ off: [], clip: null });
  carrying.set({ key: null });
}

/** The next count for a use, counting from zero: returns how many times it
 * has run before this call, and records this one. */
export function nextCount(kind: "snack" | "meal" | "wash"): number {
  const counts = homeUse.get().counts;
  homeUse.set({ counts: { ...counts, [kind]: counts[kind] + 1 } });
  return counts[kind];
}

/** Plays the use clip as game clip `by`; the apartment calls it once. */
export function useHomeClip(by: string): void {
  const { clip } = homeUse.use();
  useGameClip(by, clip);
}
