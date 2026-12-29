// Whether the player's own doll is out of her depth: the sea rooms' player
// controller sets it each frame, and HumanDoll then plays her swim strokes
// (stroking while she moves, treading when she stops) in place of any walk.
// Also her rented scuba gear: whether she has it on (tank and mask drawn).

import { createStore } from "../../rooms/shared/store.ts";

// Plain mutable flag (no store): it is written and read every frame, so it
// must not trigger React renders.
/** True while the player's own doll is out of her depth in the sea rooms. */
export const afloat = { on: false };

/** The dive shack's gear: `rented` from its counter, `wearing` while in
 * the sea rooms (tank and mask drawn by `ScubaGear.tsx`). The tank refills at
 * every descent. A store, so UI can follow it. */
export const scuba = createStore({ rented: false, wearing: false });
