// Shared state between the park band shell (`BandShell.tsx`, the writer) and
// its overlay card (`BandPanel.tsx`, the reader): whether the player is near
// the shell, what the band is doing (the hint under its name) and whether a
// tune is on. A store keeps the 3D scene and the HUD decoupled.

import { createStore } from "../../rooms/shared/store.ts";

export const bandDesk = createStore({
  /** Within earshot of the shell (BandShell sets it). */
  near: false,
  /** "Now playing: ..." or "Next set at 2:30 PM". */
  hint: "",
  /** Whether a tune is playing. */
  playing: false,
});
