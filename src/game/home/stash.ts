// The furniture stash: how many of each piece you own and loading it from a
// save. Pure rules; placing is placement.ts and buying is furnitureShop.ts.

import {
  FURNITURE_IDS,
  HOME_GRID,
  type Furniture,
  type FurnitureId,
} from "./decor.ts";
import { isRecord } from "../core/typed.ts";

/** How many of each piece the player owns; a missing id means none. */
export type Stash = Partial<Record<FurnitureId, number>>;

/** Most of one piece a player may buy. */
export const MAX_OWNED = 20;

/** Most of one piece a save may hold: more than the grid has cells could never
 * be placed. Homes decorated before the cap may own above MAX_OWNED; only
 * buying is held to it. */
const MAX_LOADED = HOME_GRID.columns * HOME_GRID.rows;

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

/**
 * A stash from a save: known pieces with whole counts, raised to what is
 * already placed so no saved home loses a piece, then capped at MAX_LOADED.
 * Anything that is not an object (a save with no stash) gets the starter set.
 * Zero counts are omitted.
 */
export function validateStash(
  value: unknown,
  placed: readonly Furniture[],
): Stash {
  const source: Record<string, unknown> = isRecord(value)
    ? value
    : STARTER_STASH;
  const stash: Stash = {};
  for (const id of FURNITURE_IDS) {
    const saved = source[id];
    const count = Math.min(
      MAX_LOADED,
      Math.max(
        typeof saved === "number" && Number.isInteger(saved) ? saved : 0,
        placed.filter((f) => f.id === id).length,
      ),
    );
    if (count > 0) stash[id] = count;
  }
  return stash;
}
