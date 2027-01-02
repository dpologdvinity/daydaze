// Gas station fuel pump one-shot sound ids and city preload rule.
import type { RoomId } from "../../game/rooms.ts";

/** Fuel pump one-shots for gas stations in the city. */
export const FUEL_SOUND_IDS = ["fuel-pump-start", "fuel-pump-stop"] as const;

export function preloadFuel(
  room: RoomId,
): readonly (typeof FUEL_SOUND_IDS)[number][] {
  return room === "city" ? FUEL_SOUND_IDS : [];
}
