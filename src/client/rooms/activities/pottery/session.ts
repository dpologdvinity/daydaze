// Shared wheel state for Clay Day: the module-level store the 3D wheel
// (`../Pottery.tsx`), `./PotteryPanel.tsx`, and the apartment `PotteryShelf`
// all read. App owns persistence (it installs `commit`); a firing can finish
// only once and never overwrites a shelf pot without an explicit choice.
import {
  addPotToShelf,
  cleanPot,
  freshClay,
  replacePotOnShelf,
  type Clay,
  type FiredPot,
  type PotTarget,
} from "../../../../game/minigames/pottery.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

type Session = {
  /** idle -> throw (shape) -> glaze -> firing -> done (or full when at SHELF_CAP). */
  phase: "idle" | "throw" | "glaze" | "firing" | "done" | "full";
  clay: Clay;
  target: PotTarget;
  /** Glaze color as a CSS hex string. */
  glaze: string;
  /** All fired pieces on the apartment shelf, newest last (up to SHELF_CAP). */
  pots: FiredPot[];
  /** The latest saved piece on the shelf (mirrors `pots.at(-1) ?? null`). */
  saved: FiredPot | null;
  /** Newly fired piece waiting for a replace-or-skip choice when the shelf is full. */
  pendingPot: FiredPot | null;
  /** Installed by App: persists the updated shelf array (and legacy `pottery`). */
  commit: ((pots: FiredPot[]) => void) | null;
};
/** The wheel session store. */
export const pottery = createStore<Session>({
  phase: "idle",
  clay: freshClay(),
  target: "bowl",
  glaze: "#d58256",
  pots: [],
  saved: null,
  pendingPot: null,
  commit: null,
});
/** Starts a fresh pot for `target`: new clay and the default glaze. */
export function startPot(target: PotTarget) {
  pottery.set({
    phase: "throw",
    clay: freshClay(),
    target,
    glaze: "#d58256",
    pendingPot: null,
  });
}
/** Completes a firing: appends a valid piece when the shelf has room, or holds
 * it as `pendingPot` in phase `"full"` until the player picks a slot to replace
 * or skips keeping it. Pays the pottery prize once either way. Does nothing
 * unless the phase is "firing" and `commit` is installed; collapsed or invalid
 * clay (`cleanPot` returns null) never pays. */
export function finishFiring() {
  const state = pottery.get();
  if (state.phase !== "firing" || !state.commit) return;
  const piece = cleanPot(state);
  if (!piece) return;
  const next = addPotToShelf(state.pots, piece);
  if (next) {
    pottery.set({ phase: "done", pots: next, saved: piece, pendingPot: null });
    state.commit(next);
  } else {
    pottery.set({ phase: "full", pendingPot: piece });
  }
  award("pottery", piece.score);
}
/** Replaces the shelf pot at `index` with the waiting `pendingPot`, keeping
 * the newly fired pot last. Does not award the firing prize again. */
export function replaceShelfPot(index: number): boolean {
  const state = pottery.get();
  if (state.phase !== "full" || !state.pendingPot || !state.commit)
    return false;
  const next = replacePotOnShelf(state.pots, index, state.pendingPot);
  if (!next) return false;
  const kept = state.pendingPot;
  pottery.set({ phase: "done", pots: next, saved: kept, pendingPot: null });
  state.commit(next);
  return true;
}
/** Drops only the newly fired unstored pot, leaving every shelf pot intact. */
export function skipPendingPot(): void {
  const state = pottery.get();
  if (state.phase !== "full" && !state.pendingPot) return;
  pottery.set({ phase: "idle", pendingPot: null });
}
