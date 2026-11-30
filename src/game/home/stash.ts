// The furniture stash: how many of each piece you own, what is spare to place,
// and buying more at the Thrift Temple. Pure rules; the save holds the stash
// and the apartment panel and shop only call these.

import {
  FURNITURE_IDS,
  placeFurniture,
  type Furniture,
  type FurnitureId,
  type Rotation,
} from "./decor.ts";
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
