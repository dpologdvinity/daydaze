// Buying furniture at the Thrift Temple: the prices, what the shop stocks and
// the purchase rule. Split from stash.ts so the shop's tables load only with the
// shop panel, not in the first download.

import { FURNITURE_CATALOG, FURNITURE_IDS, type FurnitureId } from "./decor.ts";
import { RESTORED_CABINETS, RESTORED_TABLES } from "../hobbies/restoration.ts";
import { ownedCount } from "./placement.ts";
import { MAX_OWNED, type Stash } from "./stash.ts";
import { spend } from "../economy/wallet.ts";

/** Price in coins of one of each piece, secondhand. */
export const FURNITURE_PRICES = {
  sofa: 60,
  bed: 70,
  table: 35,
  lamp: 20,
  rug: 25,
  plant: 15,
  bookshelf: 40,
  tv: 55,
  "sofa-small": 45,
  "sofa-corner": 90,
  armchair: 30,
  "coffee-table": 20,
  "aquarium-tank": 60,
  "restored-natural-table": 25,
  "restored-walnut-table": 25,
  "restored-natural-cabinet": 35,
  "restored-walnut-cabinet": 35,
  "tv-flat": 85,
  fireplace: 110,
  "rug-round": 20,
  drawer: 40,
  "bed-single": 45,
  nightstand: 15,
  desk: 40,
  "office-chair": 25,
  stool: 10,
  closet: 50,
  "table-small": 15,
  fridge: 80,
  oven: 70,
  "kitchen-sink": 60,
  "kitchen-cabinet": 35,
  bathtub: 75,
  shower: 65,
  toilet: 40,
  sink: 35,
  washer: 70,
  mirror: 30,
  "plant-tall": 20,
  vase: 10,
  "lamp-desk": 15,
  trash: 8,
  "wall-mirror": 25,
  "wall-shelf": 20,
  "wall-art": 12,
  "wall-art-wide": 20,
  "wall-lights": 18,
  "wall-neon": 45,
} as const satisfies Record<FurnitureId, number>;

/** The panel groups the Thrift Temple stocks; Kitchen and Bath wait for a
 * hardware store. */
const THRIFT_GROUPS = [
  "Living",
  "Bed and desk",
  "Plants and decor",
  "Wall",
] as const;

/** The pieces the Thrift Temple sells, in catalog order. */
export const THRIFT_FURNITURE: readonly FurnitureId[] = FURNITURE_IDS.filter(
  (id) =>
    ![...RESTORED_TABLES, ...RESTORED_CABINETS].some(
      (restored) => restored === id,
    ) && THRIFT_GROUPS.some((g) => g === FURNITURE_CATALOG[id].group),
);

/**
 * A purchase's new coins and stash, or why it failed: `not-sold` (not stocked
 * here), `broke` (too few coins), `full` (at the owned limit).
 */
export type FurnitureBuy =
  | { ok: true; coins: number; stash: Stash }
  | { ok: false; reason: "not-sold" | "broke" | "full" };

/**
 * Buys one `id` from the Thrift Temple. You may own at most MAX_OWNED of a
 * piece, and only one aquarium tank. Returns new values; inputs are untouched.
 */
export function buyFurniture(
  coins: number,
  stash: Stash,
  id: FurnitureId,
): FurnitureBuy {
  if (!THRIFT_FURNITURE.includes(id)) return { ok: false, reason: "not-sold" };
  const owned = ownedCount(stash, id);
  if (owned >= (id === "aquarium-tank" ? 1 : MAX_OWNED))
    return { ok: false, reason: "full" };
  const left = spend(coins, FURNITURE_PRICES[id]);
  if (left === null) return { ok: false, reason: "broke" };
  return { ok: true, coins: left, stash: { ...stash, [id]: owned + 1 } };
}
