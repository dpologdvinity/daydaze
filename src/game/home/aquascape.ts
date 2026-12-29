// Allowlisted freshwater tank choices shared by owners and apartment visitors.
// Every field is a closed set, so nothing free-form from a save or the network
// ever reaches the room. Stored in the HomeSave (home.ts).
import { isRecord } from "../core/typed.ts";

/** The fish a tank can hold; goldfish is the starter, the rest are discovered. */
export const TANK_FISH = ["goldfish", "tetra", "betta"] as const;
/** One tank's setup: the fish, live plants, light color and hardscape. */
export type Aquascape = {
  fish: (typeof TANK_FISH)[number];
  plants: boolean;
  lighting: "cool" | "warm";
  hardscape: "wood" | "stone";
};
/** The setup a new tank starts with. */
export const DEFAULT_AQUASCAPE: Aquascape = {
  fish: "goldfish",
  plants: true,
  lighting: "cool",
  hardscape: "wood",
};

/** A valid Aquascape from untrusted data, or undefined if any field is off-list. */
export function cleanAquascape(value: unknown): Aquascape | undefined {
  if (!isRecord(value)) return undefined;
  const fish = TANK_FISH.find((id) => id === value.fish);
  if (
    !fish ||
    typeof value.plants !== "boolean" ||
    (value.lighting !== "cool" && value.lighting !== "warm") ||
    (value.hardscape !== "wood" && value.hardscape !== "stone")
  )
    return undefined;
  return {
    fish,
    plants: value.plants,
    lighting: value.lighting,
    hardscape: value.hardscape,
  };
}

/**
 * Validates a requested tank change. Any fish other than the goldfish needs the
 * aquarium to have been discovered (`discoveredAquarium`); returns null when the
 * value is invalid or not yet unlocked.
 */
export function changeAquascape(
  value: unknown,
  discoveredAquarium: boolean,
): Aquascape | null {
  const next = cleanAquascape(value);
  if (!next || (next.fish !== "goldfish" && !discoveredAquarium)) return null;
  return next;
}
