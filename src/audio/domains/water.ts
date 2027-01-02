// Shoreline entry and swim-stroke recordings, preloaded at Open Water.
import type { RoomId } from "../../game/rooms.ts";

/** Shoreline entry and swim-stroke recordings, preloaded at Open Water. */
export const SHORELINE_SOUND_IDS = [
  "shoreline-entry",
  "shoreline-bubbles",
] as const;

export function preloadShoreline(
  room: RoomId,
): readonly (typeof SHORELINE_SOUND_IDS)[number][] {
  return room === "open-water" ? SHORELINE_SOUND_IDS : [];
}
