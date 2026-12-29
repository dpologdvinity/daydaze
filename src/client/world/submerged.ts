// Whether the player is under the water (a dive): the room's ambience gives way
// to the muffled underwater loop (audio/ambience.ts). Set by PlayerController.
import { createStore } from "../rooms/shared/store.ts";

/** `on` is true while the player is below the surface; read by RoomAudio. */
export const submergedView = createStore({ on: false });
