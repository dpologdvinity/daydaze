// Door one-shot sound ids: interior room doors and car doors.
import type { RoomId } from "../../game/rooms.ts";

/** Interior room door open/close. */
export const ROOM_DOOR_SOUND_IDS = [
  "room-door-open",
  "room-door-close",
] as const;

/** Car door open/close. */
export const CAR_DOOR_SOUND_IDS = ["car-door-open", "car-door-close"] as const;

export function preloadRoomDoors(): readonly (typeof ROOM_DOOR_SOUND_IDS)[number][] {
  return ROOM_DOOR_SOUND_IDS;
}

export function preloadCarDoors(
  room: RoomId,
): readonly (typeof CAR_DOOR_SOUND_IDS)[number][] {
  return room === "city" ? CAR_DOOR_SOUND_IDS : [];
}
