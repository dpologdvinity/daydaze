// The furniture stash: what you own, what is spare to place, and loading a
// stash from an untrusted save.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Furniture } from "./decor.ts";
import {
  MAX_OWNED,
  STARTER_STASH,
  placeOwned,
  spare,
  validateStash,
} from "./stash.ts";

const lamp = (cell: [number, number]): Furniture => ({
  id: "lamp",
  cell,
  rotation: 0,
});

test("a piece is spare while placed pieces are fewer than owned", () => {
  assert.equal(spare({ lamp: 2 }, [lamp([0, 1])], "lamp"), 1);
  assert.equal(spare({ lamp: 1 }, [lamp([0, 1])], "lamp"), 0);
  assert.equal(spare({}, [], "lamp"), 0);
});

test("placing a piece you do not have spare is refused", () => {
  assert.equal(placeOwned({}, [], "lamp", [0, 1], 0), null);
  const placed = placeOwned({ lamp: 1 }, [], "lamp", [0, 1], 0);
  assert.deepEqual(placed, [lamp([0, 1])]);
  assert.equal(placeOwned({ lamp: 1 }, placed ?? [], "lamp", [3, 3], 0), null);
});

test("an owned piece still has to fit the grid", () => {
  assert.equal(
    placeOwned({ lamp: 2 }, [lamp([0, 1])], "lamp", [0, 1], 0),
    null,
  );
});

test("a save with no stash gets the starter set", () => {
  assert.deepEqual(validateStash(undefined, []), STARTER_STASH);
  assert.deepEqual(validateStash("sofa", []), STARTER_STASH);
});

test("a saved stash keeps only known pieces with sane counts", () => {
  const stash = validateStash(
    { sofa: 2, lamp: -1, rug: 1.5, plant: "3", ghost: 4, bed: MAX_OWNED + 1 },
    [],
  );
  assert.deepEqual(stash, { sofa: 2 });
});

test("a home placed before stashes existed keeps every piece", () => {
  const stash = validateStash({ sofa: 1 }, [
    lamp([0, 1]),
    lamp([2, 2]),
    { id: "sofa", cell: [4, 4], rotation: 0 },
  ]);
  assert.equal(stash.lamp, 2);
  assert.equal(stash.sofa, 1);
});

test("loading never hands back the starter set by reference", () => {
  const stash = validateStash(undefined, []);
  stash.lamp = 99;
  assert.notEqual(STARTER_STASH.lamp, 99);
});
