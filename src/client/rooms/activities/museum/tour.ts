// The museum tour's shared state: which exhibit the camera is on.
import { createStore } from "../../shared/store.ts";

/** Which exhibit the visitor is looking at (an index into EXHIBITS), or
 * null while she walks the hall. The panel sets it, the scene frames it. */
export const tour = createStore<{ focus: number | null }>({ focus: null });

/** Frame exhibit `focus` (an index into EXHIBITS), or pass null to end the
 * tour and release the camera. */
export function look(focus: number | null) {
  tour.set({ focus });
}
