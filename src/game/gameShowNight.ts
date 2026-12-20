// Game-show night's host: on the night, the Hotel Rooftop puts a host on the
// deck with a glowing pad in front that opens Buzzer & Wheel
// (src/minigames/gameShow/). Off the night there is neither. One layout,
// shared by the hotspots and the client scene.
import { nightsAt } from "./events.ts";
import type { RoomId } from "./rooms.ts";
import type { Vec2 } from "./walk.ts";

/** Where the host stands (`at`, facing `rot` radians about Y) and where you
 * stand to play (`spot`), per venue. Both are on open floor. */
export const GAME_SHOW_HOSTS: Partial<
  Record<RoomId, { at: Vec2; rot: number; spot: Vec2 }>
> = {
  // the open deck east of the loungers, between the cabanas and the spawn,
  // the host facing west into the room
  "hotel-rooftop": { at: [4.6, 1.4], rot: -Math.PI / 2, spot: [3.2, 1.4] },
};

/** Whether a Buzzer & Wheel round in `room` at `ms` is the night's hosted one. */
export const hostedGameShow = (room: RoomId, ms: number): boolean =>
  GAME_SHOW_HOSTS[room] !== undefined &&
  nightsAt(room, ms).some((n) => n.id === "game-show-night");
