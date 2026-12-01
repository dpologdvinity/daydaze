// Carrying small apartment furniture: which pieces can be carried, who may
// carry, which piece is in reach, the cell under a tapped floor point, and
// setting a piece down.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FURNITURE_CATALOG,
  type Furniture,
  type FurnitureId,
} from "./decor.ts";
import { pieceKey } from "./uses.ts";
import {
  SMALL_PIECES,
  cellAt,
  heldPiece,
  setDown,
  smallPieceNear,
} from "./carry.ts";

const at = (id: FurnitureId, c: number, r: number): Furniture => ({
  id,
  cell: [c, r],
  rotation: 0,
});

test("only the small pieces can be carried, and they are all one cell", () => {
  assert.deepEqual([...SMALL_PIECES].sort(), [
    "lamp-desk",
    "stool",
    "trash",
    "vase",
  ]);
  for (const id of SMALL_PIECES) {
    const { width, depth, wall } = FURNITURE_CATALOG[id];
    assert.equal(wall, false, id);
    assert.deepEqual([width, depth], [1, 1], id);
  }
});

test("the nearest small piece within reach is found, only for the owner", () => {
  // cell (1, 1) is centered on (-2.5, -1.5); cell (6, 4) on (2.5, 1.5)
  const home = [at("sofa", 2, 3), at("vase", 1, 1), at("stool", 6, 4)];
  assert.equal(smallPieceNear(home, [-2.5, -0.9], true), 1);
  assert.equal(smallPieceNear(home, [2.5, 1.0], true), 2);
  assert.equal(smallPieceNear(home, [0, 0], true), -1);
  assert.equal(smallPieceNear(home, [-2.5, -0.9], false), -1);
});

test("a tapped floor point is the cell under it, and off the floor is none", () => {
  assert.deepEqual(cellAt([-3.9, -2.9]), [0, 0]);
  assert.deepEqual(cellAt([0.2, 0.2]), [4, 3]);
  assert.deepEqual(cellAt([3.99, 2.99]), [7, 5]);
  assert.equal(cellAt([4.1, 0]), null);
  assert.equal(cellAt([0, -3.1]), null);
});

test("a carried piece goes down on a free cell and nowhere else", () => {
  const vase = at("vase", 1, 1);
  const table = at("table", 4, 2);
  const home = [vase, table];
  const down = setDown(home, pieceKey(vase), [6, 4]);
  assert.deepEqual(down?.[0]?.cell, [6, 4]);
  assert.equal(down?.length, 2);
  // an occupied cell, off the grid, a piece that is gone, a heavy piece
  assert.equal(setDown(home, pieceKey(vase), [4, 2]), null);
  assert.equal(setDown(home, pieceKey(vase), [8, 0]), null);
  assert.equal(setDown(home, "vase@5,5", [6, 4]), null);
  assert.equal(setDown(home, pieceKey(table), [0, 0]), null);
});

test("the old cell is free again for the piece that was carried", () => {
  const vase = at("vase", 1, 1);
  assert.deepEqual(setDown([vase], pieceKey(vase), [1, 1])?.[0]?.cell, [1, 1]);
});

test("the piece in her hands is the owner's only: a visit shows none", () => {
  const vase = at("vase", 1, 1);
  const home = [vase, at("table", 4, 2)];
  assert.equal(heldPiece(home, pieceKey(vase), true), vase);
  assert.equal(heldPiece(home, pieceKey(vase), false), undefined);
  assert.equal(heldPiece(home, null, true), undefined);
  assert.equal(heldPiece(home, "vase@5,5", true), undefined);
});
