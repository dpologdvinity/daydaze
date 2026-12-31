// Carrying small apartment furniture: which pieces the owner can pick up, which
// one is in reach, where a tapped floor point lands on the grid, and setting a
// piece down. Pure; the room plays the clips and draws the piece in her hands.
// A carried piece stays in the saved layout (the room just hides it), so
// setting down is an ordinary `moveFurniture` and nothing new is saved.
// Positions are [x, z] meters in the apartment frame; cells are the 1 m grid
// squares anchored at HOME_ORIGIN.

import { HOME_ORIGIN, centerOf } from "../seats.ts";
import type { Vec2 } from "../core/walk.ts";
import {
  HOME_GRID,
  moveFurniture,
  type Furniture,
  type FurnitureId,
} from "./decor.ts";
import { pieceKey } from "./uses.ts";

/** The pieces light enough to pick up, all one cell. */
export const SMALL_PIECES: readonly FurnitureId[] = [
  "vase",
  "lamp-desk",
  "trash",
  "stool",
];

/** How close (m) she must stand to a piece to pick it up. */
export const REACH = 1.4;

/**
 * The index in `furniture` of the nearest small piece whose center is within
 * REACH of `pos`, or -1 if none (and always -1 for a guest: only the owner
 * carries, since a guest can't rearrange the room).
 */
export function smallPieceNear(
  furniture: readonly Furniture[],
  pos: Vec2,
  owner: boolean,
): number {
  let best = -1;
  let bestDist = REACH;
  if (!owner) return best;
  furniture.forEach((item, index) => {
    if (!SMALL_PIECES.includes(item.id)) return;
    const [x, z] = centerOf(item);
    const dist = Math.hypot(x - pos[0], z - pos[1]);
    if (dist >= bestDist) return;
    best = index;
    bestDist = dist;
  });
  return best;
}

/** The [column, row] grid cell under a floor point, or null off the 8 x 6 grid. */
export function cellAt(point: Vec2): [number, number] | null {
  const column = Math.floor(point[0] - HOME_ORIGIN[0]);
  const row = Math.floor(point[1] - HOME_ORIGIN[1]);
  if (column < 0 || column >= HOME_GRID.columns) return null;
  if (row < 0 || row >= HOME_GRID.rows) return null;
  return [column, row];
}

/** The piece in her hands, found by its `pieceKey`: only the owner holds one,
 * so while visiting (or with the piece gone) there is none. */
export function heldPiece(
  furniture: readonly Furniture[],
  key: string | null,
  owner: boolean,
): Furniture | undefined {
  if (!owner || key === null) return undefined;
  return furniture.find((f) => pieceKey(f) === key);
}

/**
 * The layout with the carried piece (found by its `pieceKey`) set down on
 * `cell`, or null when the cell isn't free, the piece is gone or it is not a
 * small one. Returns a new array; `furniture` is not mutated.
 */
export function setDown(
  furniture: readonly Furniture[],
  key: string,
  cell: readonly [number, number],
): Furniture[] | null {
  const index = furniture.findIndex((f) => pieceKey(f) === key);
  const piece = furniture[index];
  if (!piece || !SMALL_PIECES.includes(piece.id)) return null;
  return moveFurniture(furniture, index, cell);
}
