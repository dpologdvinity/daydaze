// Where Belt Sushi Yard's conveyor sits and what each plate color costs, so the
// belt (SushiBelt.tsx), the counter that carries it (SushiBar.tsx) and the
// price legend on the wall all agree. Real kaiten shops price by plate color;
// each Sushi Catch kind rides on one tier. Part of the shops rooms (see
// ../README.md); the round rules are src/game/minigames/sushiCatch.ts.

import type { Plate } from "../../../../game/minigames/sushiCatch.ts";

/** Top surface of the belt, meters above the floor. */
export const BELT_Y = 0.93;
/** The belt's centerline, in room z; the counter's ledge is in front of it. */
export const BELT_Z = -0.88;
/** The belt's width (meters). */
export const BELT_W = 0.26;
/** The plate's diameter (meters). */
export const PLATE_D = 0.2;

/** A price tier: the plate's color, its name on the legend and its price. */
export type Tier = { id: string; color: string; name: string; price: string };

/** The five tiers, cheapest first; prices are the legend's display text. */
export const TIERS: readonly Tier[] = [
  { id: "white", color: "#ece8de", name: "White", price: "$2" },
  { id: "blue", color: "#2f5ea8", name: "Blue", price: "$3" },
  { id: "red", color: "#c23a2e", name: "Red", price: "$4" },
  { id: "gold", color: "#d6a73a", name: "Gold", price: "$5" },
  { id: "black", color: "#25252a", name: "Black", price: "$6" },
];

/** Which tier each Sushi Catch plate kind rides on. */
export const TIER_OF: Readonly<Record<Plate, Tier["id"]>> = {
  cucumber: "white",
  tamago: "white",
  shrimp: "blue",
  salmon: "red",
  tuna: "gold",
  eel: "black",
};

/** The color of the plate a kind is served on. */
export function plateColor(kind: Plate): string {
  const tier = TIERS.find((t) => t.id === TIER_OF[kind]);
  return tier?.color ?? "#ece8de";
}
