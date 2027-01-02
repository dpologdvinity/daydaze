// Resolves the local player's and a remote peer's physical venue inside the
// active room copy, distinguishing a walk-in interior from the "city"
// transport room. Pure glue over `here.ts` and `walkIns.ts`.

import { peerVenueAt, venueFor } from "../../game/city/buildings/walkIns.ts";
import type { RoomId } from "../../game/core/roomTypes.ts";
import { getWalkInVenue } from "../city/here.ts";

/** Minimal slice of `OnlineSession` needed to read local and peer venues. */
export type VenueSession = {
  room(): { roomId: RoomId } | null;
  remotePlayers: ReadonlyMap<string, unknown>;
};

/** Narrowing guard for remote player entries with an optional `next` pose. */
function nextPoseOf(value: unknown): { x: number; z: number } | null {
  if (typeof value !== "object" || value === null || !("next" in value))
    return null;
  const next: unknown = Reflect.get(value, "next");
  if (typeof next !== "object" || next === null) return null;
  const x: unknown = Reflect.get(next, "x");
  const z: unknown = Reflect.get(next, "z");
  return typeof x === "number" && typeof z === "number" ? { x, z } : null;
}

/** The local player's physical venue (walk-in interior when inside one in the
 * city, else the transport room), or null when not in a room. */
export function localVenue(
  session: Pick<VenueSession, "room"> | null | undefined,
  walkIn: RoomId | null = getWalkInVenue(),
): RoomId | null {
  const roomId = session?.room()?.roomId;
  return roomId ? venueFor(roomId, walkIn) : null;
}

/** A remote peer's physical venue derived from their server-accepted pose in
 * the city (null when missing), or the transport room in standalone rooms. */
export function peerVenue(
  session: VenueSession | null | undefined,
  id: string,
): RoomId | null {
  const roomId = session?.room()?.roomId;
  if (!roomId) return null;
  return peerVenueAt(roomId, nextPoseOf(session?.remotePlayers.get(id)));
}

/** Whether both the local player and peer `id` physically occupy `venue`. */
export function bothInVenue(
  session: VenueSession | null | undefined,
  id: string,
  venue: RoomId,
  walkIn: RoomId | null = getWalkInVenue(),
): boolean {
  return (
    localVenue(session, walkIn) === venue && peerVenue(session, id) === venue
  );
}
