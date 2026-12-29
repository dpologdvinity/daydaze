// Store for the open player card and your mute list. Mutes persist in
// localStorage, validated on load; when storage is blocked they last only this
// visit.

import { cleanMutes, MUTES_KEY, toggleMute } from "../../net/mutes.ts";
import { createStore } from "../rooms/shared/store.ts";

/** The saved mute list, cleaned by `cleanMutes` (bad entries dropped); empty
 * when storage is missing or blocked. */
function loadMutes(): string[] {
  try {
    return cleanMutes(localStorage.getItem(MUTES_KEY));
  } catch {
    return [];
  }
}

/** The player whose card is open (tapped in the world), and who's muted. */
export const peerCard = createStore<{
  open: { id: string; name: string } | null;
  mutes: string[];
}>({
  open: null,
  mutes: loadMutes(),
});

/** Mutes a player's chat, or unmutes them if already muted (a toggle), and
 * saves the list. */
export function mute(id: string) {
  const mutes = toggleMute(peerCard.get().mutes, id);
  peerCard.set({ mutes });
  try {
    localStorage.setItem(MUTES_KEY, JSON.stringify(mutes));
  } catch {
    // private browsing: the mute lasts this visit
  }
}
