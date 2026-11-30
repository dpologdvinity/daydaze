// The furniture stash: how many of each piece you own, what is spare to place,
// and buying more at the Thrift Temple. Pure rules; the save holds the stash
// and the apartment panel and shop only call these.

import {
  FURNITURE_CATALOG,
  FURNITURE_IDS,
  placeFurniture,
  type Furniture,
  type FurnitureId,
  type Rotation,
} from "./decor.ts";
import { spend } from "../wallet.ts";
import { isRecord } from "../typed.ts";

/** How many of each piece the player owns; a missing id means none. */
export type Stash = Partial<Record<FurnitureId, number>>;

/** Most of one piece a player may own, so a save stays small. */
export const MAX_OWNED = 20;

/** The original eight pieces, one each: a new player can live in the flat. */
export const STARTER_STASH: Readonly<Stash> = {
  sofa: 1,
  bed: 1,
  table: 1,
  lamp: 1,
  rug: 1,
  plant: 1,
  bookshelf: 1,
  tv: 1,
};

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
  (id) => THRIFT_GROUPS.some((g) => g === FURNITURE_CATALOG[id].group),
);

/** How many of `id` the player owns. */
export const ownedCount = (stash: Stash, id: FurnitureId): number =>
  stash[id] ?? 0;

/** How many of `id` are owned but not placed in the apartment. */
export function spare(
  stash: Stash,
  placed: readonly Furniture[],
  id: FurnitureId,
): number {
  return ownedCount(stash, id) - placed.filter((f) => f.id === id).length;
}

/** `placeFurniture`, but only for a piece that is spare in the stash. */
export function placeOwned(
  stash: Stash,
  placed: readonly Furniture[],
  id: FurnitureId,
  cell: readonly [number, number],
  rotation: Rotation,
  variant = 0,
): Furniture[] | null {
  if (spare(stash, placed, id) <= 0) return null;
  return placeFurniture(placed, id, cell, rotation, variant);
}

/** A purchase's new coins and stash, or why it failed. */
export type FurnitureBuy =
  | { ok: true; coins: number; stash: Stash }
  | { ok: false; reason: "not-sold" | "broke" | "full" };

/** Buys one `id` from the Thrift Temple. */
export function buyFurniture(
  coins: number,
  stash: Stash,
  id: FurnitureId,
): FurnitureBuy {
  if (!THRIFT_FURNITURE.includes(id)) return { ok: false, reason: "not-sold" };
  const owned = ownedCount(stash, id);
  if (owned >= MAX_OWNED) return { ok: false, reason: "full" };
  const left = spend(coins, FURNITURE_PRICES[id]);
  if (left === null) return { ok: false, reason: "broke" };
  return { ok: true, coins: left, stash: { ...stash, [id]: owned + 1 } };
}

/**
 * A stash from a save: known pieces with whole counts from 1 to MAX_OWNED,
 * then raised to what is already placed so no saved home loses a piece. A save
 * with no stash gets the starter set.
 */
export function validateStash(
  value: unknown,
  placed: readonly Furniture[],
): Stash {
  const stash: Stash = {};
  if (isRecord(value)) {
    for (const id of FURNITURE_IDS) {
      const count = value[id];
      if (
        typeof count === "number" &&
        Number.isInteger(count) &&
        count > 0 &&
        count <= MAX_OWNED
      ) {
        stash[id] = count;
      }
    }
  } else {
    Object.assign(stash, STARTER_STASH);
  }
  for (const id of FURNITURE_IDS) {
    const count = placed.filter((f) => f.id === id).length;
    if (count > ownedCount(stash, id)) stash[id] = Math.min(count, MAX_OWNED);
  }
  return stash;
}
