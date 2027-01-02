// The public destination/transport-room relationship shared by the directory
// aggregator, network response validator and discovery view. A walk-in is
// physically part of the city; private apartments and jail have no public copy.
import { isWalkInVenue } from "../game/city/buildings/walkIns.ts";
import { SOLO_ROOMS, type RoomId } from "../game/core/roomTypes.ts";

/** Whether a destination belongs in an identity-free public directory. */
export function isPublicHotspot(room: RoomId, host: RoomId): boolean {
  return (
    !SOLO_ROOMS.has(room) &&
    !SOLO_ROOMS.has(host) &&
    (room === host || (host === "city" && isWalkInVenue(room)))
  );
}
