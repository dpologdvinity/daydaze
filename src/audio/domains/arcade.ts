// Retro Boardwalk Arcade one-shot sound ids and preload rule.
import type { RoomId } from "../../game/rooms.ts";

/** Retro Boardwalk Arcade one-shots, preloaded inside boardwalk-arcade. */
export const ARCADE_SOUND_IDS = [
  "arcade-select",
  "arcade-hit",
  "arcade-coin",
  "arcade-bonus",
  "arcade-fail",
  "arcade-win",
  "arcade-gameover",
] as const;

export function preloadArcade(
  room: RoomId,
): readonly (typeof ARCADE_SOUND_IDS)[number][] {
  return room === "boardwalk-arcade" ? ARCADE_SOUND_IDS : [];
}
