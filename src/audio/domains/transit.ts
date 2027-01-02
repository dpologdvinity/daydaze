// Transit door/air-brake one-shots and looping street recordings.
import type { RoomId } from "../../game/rooms.ts";

/** Transit door and air-brake one-shots (the bus loops are STREET_LOOP_IDS). */
export const TRANSIT_SOUND_IDS = [
  "transit-door-open",
  "transit-door-close",
  "transit-air-brake",
] as const;

/** Looping street recordings: city bus, ice cream truck jingle, grill and
 * night market. Levels come from streetAudio.ts and the vendor players. */
export const STREET_LOOP_IDS = [
  "bus-idle-recording",
  "bus-moving-recording",
  "ice-cream-jingle",
  "street-grill",
  "night-market-crowd",
  "night-market-sizzle",
] as const;

export function preloadTransit(
  room: RoomId,
): readonly (typeof TRANSIT_SOUND_IDS)[number][] {
  return room === "city" ? TRANSIT_SOUND_IDS : [];
}
