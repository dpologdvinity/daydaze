// Skatepark rolling loop, wheel spin, and ollie landing recordings.
import type { RoomId } from "../../game/rooms.ts";

/** Skatepark rolling loop, wheel spin, and ollie landing recordings. */
export const SKATE_SOUND_IDS = [
  "skate-roll",
  "skate-wheels",
  "skate-land",
] as const;

export function preloadSkate(
  room: RoomId,
): readonly (typeof SKATE_SOUND_IDS)[number][] {
  return room === "skatepark" ? SKATE_SOUND_IDS : [];
}
