// The furniture stash: what you own, what is spare to place, and loading a
// stash from an untrusted save.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Furniture } from "./decor.ts";
import { MAX_OWNED, STARTER_STASH, validateStash } from "./stash.ts";

const lamp = (cell: [number, number]): Furniture => ({
  id: "lamp",
  cell,
  rotation: 0,
});

test("a save with no stash gets the starter set", () => {
  assert.deepEqual(validateStash(undefined, []), STARTER_STASH);
  assert.deepEqual(validateStash("sofa", []), STARTER_STASH);
});

test("a saved stash keeps only known pieces with whole counts, capped", () => {
  const stash = validateStash(
    { sofa: 2, lamp: -1, rug: 1.5, plant: "3", ghost: 4, bed: MAX_OWNED + 1 },
    [],
  );
  assert.deepEqual(stash, { sofa: 2, bed: MAX_OWNED });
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

test("the starter stash is the original eight pieces, one each", () => {
  assert.deepEqual(Object.keys(STARTER_STASH), [
    "sofa",
    "bed",
    "table",
    "lamp",
    "rug",
    "plant",
    "bookshelf",
    "tv",
  ]);
  assert.ok(Object.values(STARTER_STASH).every((n) => n === 1));
});
