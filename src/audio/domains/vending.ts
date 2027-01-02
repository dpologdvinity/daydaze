// Vending machine interaction one-shot sound ids and room preload rule.
import type { RoomId } from "../../game/rooms.ts";

/** Vending machine interaction recordings (public/audio/<id>.ogg). */
export const VENDING_SOUND_IDS = [
  "vending-button",
  "vending-payment",
  "vending-dispense",
  "vending-error",
] as const;

const VENDING_ROOMS: readonly RoomId[] = [
  "city",
  "market",
  "arcade-bar",
  "boardwalk-arcade",
];

export function preloadVending(
  room: RoomId,
): readonly (typeof VENDING_SOUND_IDS)[number][] {
  return VENDING_ROOMS.includes(room) ? VENDING_SOUND_IDS : [];
}
