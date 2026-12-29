// Placing owned furniture: which pieces are spare and placing one. Split from
// stash.ts so only the lazy apartment panel loads it.

import {
  placeFurniture,
  type Furniture,
  type FurnitureId,
  type Rotation,
} from "./decor.ts";
import type { Stash } from "./stash.ts";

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

/**
 * `placeFurniture`, but only for a piece that is spare in the stash. Returns
 * the new layout, or null when none is spare or the cell, rotation or variant
 * is rejected by `placeFurniture`.
 */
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
