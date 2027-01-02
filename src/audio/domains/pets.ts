// Animal-specific pet interaction one-shot sound ids and room preload rule.
import type { RoomId } from "../../game/rooms.ts";

/** Animal-specific pet interaction one-shots (public/audio/<id>.ogg). */
export const PET_SOUND_IDS = [
  "pet-dog",
  "pet-cat-meow",
  "pet-cat-purr",
] as const;

const PET_ROOMS: readonly RoomId[] = ["apartment", "city", "zoo"];

export function preloadPets(
  room: RoomId,
): readonly (typeof PET_SOUND_IDS)[number][] {
  return PET_ROOMS.includes(room) ? PET_SOUND_IDS : [];
}
