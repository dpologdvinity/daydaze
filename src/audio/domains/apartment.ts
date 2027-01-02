// Apartment furnishing, appliance, and adult grow-chore one-shot sound ids.
import { allows, type ContentTier } from "../../game/core/age.ts";
import type { RoomId } from "../../game/rooms.ts";

/** Apartment furnishing and appliance one-shots, preloaded inside the flat. */
export const APARTMENT_SOUND_IDS = [
  "apartment-place",
  "apartment-move",
  "apartment-switch",
  "apartment-fridge",
  "apartment-oven",
] as const;

/** Adult-only apartment grow chore one-shots. */
export const APARTMENT_CHORE_SOUND_IDS = [
  "farm-plant",
  "farm-water",
  "farm-harvest",
] as const;

export function preloadApartment(
  room: RoomId,
): readonly (typeof APARTMENT_SOUND_IDS)[number][] {
  return room === "apartment" ? APARTMENT_SOUND_IDS : [];
}

export function preloadApartmentChores(
  room: RoomId,
  tier: ContentTier,
): readonly (typeof APARTMENT_CHORE_SOUND_IDS)[number][] {
  return room === "apartment" && allows(tier, "drugs")
    ? APARTMENT_CHORE_SOUND_IDS
    : [];
}
