// Vehicle collision one-shot sound ids and city preload rule.
import type { RoomId } from "../../game/rooms.ts";

/** Fresh vehicle collision recordings, preloaded only in the city. */
export const VEHICLE_IMPACT_IDS = [
  "vehicle-bump",
  "vehicle-bump-alt",
  "vehicle-crash",
  "vehicle-crash-alt",
  "vehicle-scrape",
  "vehicle-scrape-alt",
] as const;

export function preloadVehicleImpacts(
  room: RoomId,
): readonly (typeof VEHICLE_IMPACT_IDS)[number][] {
  return room === "city" ? VEHICLE_IMPACT_IDS : [];
}
