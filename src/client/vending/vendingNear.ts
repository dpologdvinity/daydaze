// Whether the player stands at a vending machine, shared by the scene (which
// measures it) and the overlay's panel (which shows the soda).
import { createStore } from "../rooms/shared/store.ts";

/** `near` is true while she stands at a machine; written by `VendingWatch`, read by `VendingPanel`. */
export const vendingNear = createStore({ near: false });
