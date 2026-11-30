// What is switched off in the apartment and the doll's clip while she uses a
// piece. Lives in memory, not the save: every light is back on next visit.
// Same shape as the work clips (shared/game3d/workClip.ts): a store, a timer
// that hands the doll back, and a hook the room calls once.

import type { GameClipId } from "../../game/dance/moves.ts";
import { toggled } from "../../game/home/uses.ts";
import { useGameClip } from "./shared/game3d/gameClip.ts";
import { createStore } from "./shared/store.ts";

export const homeUse = createStore<{
  /** Keys (`pieceKey`) of the lights and screens switched off. */
  off: readonly string[];
  /** The clip she plays now, if any. */
  clip: GameClipId | null;
  /** How many times each use has run, to take items in turn. */
  counts: { snack: number; meal: number; wash: number };
}>({ off: [], clip: null, counts: { snack: 0, meal: 0, wash: 0 } });

/** Flips a piece on or off. */
export function flip(key: string): void {
  homeUse.set({ off: toggled(homeUse.get().off, key) });
}

/** Plays `clip` for `seconds`, then hands the doll back unless a newer clip
 * has started. */
export function playClip(clip: GameClipId, seconds: number): void {
  homeUse.set({ clip });
  setTimeout(() => {
    if (homeUse.get().clip === clip) homeUse.set({ clip: null });
  }, seconds * 1000);
}

/** The next count for a use, counting from zero. */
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
