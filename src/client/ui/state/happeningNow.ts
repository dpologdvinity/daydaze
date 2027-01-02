// Open/closed state for the Happening Now discovery panel, shared between the
// menu tile in Overlay.tsx and the panel mounted in App.tsx.
import { createStore } from "../../rooms/shared/store.ts";

/** Whether the Happening Now discovery panel is open. */
export const happeningNow = createStore({ open: false });

/** Opens the Happening Now panel. */
export const openHappeningNow = () => happeningNow.set({ open: true });

/** Closes the Happening Now panel. */
export const closeHappeningNow = () => happeningNow.set({ open: false });
