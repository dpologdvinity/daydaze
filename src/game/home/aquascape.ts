// Allowlisted freshwater tank choices shared by owners and apartment visitors.
import { isRecord } from "../core/typed.ts";

export const TANK_FISH = ["goldfish", "tetra", "betta"] as const;
export type Aquascape = {
  fish: (typeof TANK_FISH)[number];
  plants: boolean;
  lighting: "cool" | "warm";
  hardscape: "wood" | "stone";
};
export const DEFAULT_AQUASCAPE: Aquascape = {
  fish: "goldfish",
  plants: true,
  lighting: "cool",
  hardscape: "wood",
};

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

export function changeAquascape(
  value: unknown,
  discoveredAquarium: boolean,
): Aquascape | null {
  const next = cleanAquascape(value);
  if (!next || (next.fish !== "goldfish" && !discoveredAquarium)) return null;
  return next;
}
