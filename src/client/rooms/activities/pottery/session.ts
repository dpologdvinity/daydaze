// Shared wheel state for Clay Day: the module-level store the 3D wheel
// (`../Pottery.tsx`) and `./PotteryPanel.tsx` both read. App owns persistence
// (it installs `commit`); a firing can finish only once.
import {
  cleanPot,
  freshClay,
  type Clay,
  type FiredPot,
  type PotTarget,
} from "../../../../game/minigames/pottery.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

type Session = {
  /** idle -> throw (shape) -> glaze -> firing -> done. */
  phase: "idle" | "throw" | "glaze" | "firing" | "done";
  clay: Clay;
  target: PotTarget;
  /** Glaze color as a CSS hex string. */
  glaze: string;
  /** The piece just fired, shown on the done screen. */
  saved: FiredPot | null;
  /** Installed by App: stores the fired piece on the apartment shelf. */
  commit: ((piece: FiredPot) => void) | null;
};
/** The wheel session store. */
export const pottery = createStore<Session>({
  phase: "idle",
  clay: freshClay(),
  target: "bowl",
  glaze: "#d58256",
  saved: null,
  commit: null,
});
/** Starts a fresh pot for `target`: new clay and the default glaze. */
export function startPot(target: PotTarget) {
  pottery.set({ phase: "throw", clay: freshClay(), target, glaze: "#d58256" });
}
/** Completes a firing: keeps a valid piece, hands it to App and awards the
 * prize. Does nothing unless the phase is "firing" and `commit` is installed;
 * collapsed or invalid clay (`cleanPot` returns null) never pays. */
export function finishFiring() {
  const state = pottery.get();
  if (state.phase !== "firing" || !state.commit) return;
  const piece = cleanPot(state);
  if (!piece) return;
  pottery.set({ phase: "done", saved: piece });
  state.commit(piece);
  award("pottery", piece.score);
}
