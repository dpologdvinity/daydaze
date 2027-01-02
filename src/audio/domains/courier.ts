// Courier contract one-shot sound ids and city preload rule.
import type { RoomId } from "../../game/rooms.ts";

/** Courier contract cues (see courierSounds.ts). */
export const COURIER_SOUND_IDS = [
  "courier-phone",
  "courier-handoff",
  "courier-damage-box",
  "courier-damage-jars",
  "courier-damage-rattle",
  "courier-warning",
  "courier-cash",
  "courier-success",
  "courier-failed",
  "courier-seized",
] as const;

export function preloadCourier(
  room: RoomId,
): readonly (typeof COURIER_SOUND_IDS)[number][] {
  return room === "city" ? COURIER_SOUND_IDS : [];
}
