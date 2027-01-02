// Shared clue state between App's save, the HUD journal and the room props.
// Converts the player's world position into the current venue's local floor.
import {
  localPoint,
  walkInAt,
} from "../../../../game/city/buildings/walkIns.ts";
import type { RoomId } from "../../../../game/rooms.ts";
import type { Vec2 } from "../../../../game/core/walk.ts";
import type { SecretJournal } from "../../../../game/hobbies/secretChains.ts";
import { createStore } from "../../shared/store.ts";

export const secretDesk = createStore<{ journal: SecretJournal | undefined }>({
  journal: undefined,
});

/** A position on the indicated venue floor, or null for a stale venue, a
 * player on a different floor, or an invalid coordinate. */
export function secretPlayerPosition(
  room: RoomId,
  venue: RoomId,
  spot: { x: number; y: number; z: number },
): Vec2 | null {
  if (![spot.x, spot.y, spot.z].every(Number.isFinite)) return null;
  if (room !== "city")
    return room === venue && Math.abs(spot.y) <= 0.8 ? [spot.x, spot.z] : null;
  const walkIn = walkInAt(spot.x, spot.z);
  if (
    !walkIn ||
    walkIn.venue !== venue ||
    Math.abs(spot.y - walkIn.floor.origin[1]) > 0.8
  )
    return null;
  return localPoint(walkIn.floor, [spot.x, spot.z]);
}
