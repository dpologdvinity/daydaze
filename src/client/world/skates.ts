// Where skates can go on (the streets, the rink, the skatepark) and how much
// faster she rolls than she walks.
import type { RoomId } from "../../game/rooms.ts";
import { createStore } from "../rooms/shared/store.ts";

/** Where skates can go on: out on the streets, the rink and the skatepark. */
export const SKATE_ROOMS: ReadonlySet<RoomId> = new Set<RoomId>([
  "city",
  "roller-rink",
  "skatepark",
]);

/** Speed multiplier applied to the walk while skates are on. */
export const SKATE_SPEED = 1.5;

/** Whether the player has her roller skates on. */
export const skates = createStore({ on: false });

/** Puts skates on or off, notifying subscribers only when the state changes. */
export function setSkates(on: boolean) {
  if (skates.get().on !== on) skates.set({ on });
}
