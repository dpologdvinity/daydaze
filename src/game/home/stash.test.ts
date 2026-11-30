// The furniture stash: what you own, what is spare to place, buying at the
// Thrift Temple, and loading a stash from an untrusted save.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FURNITURE_CATALOG, FURNITURE_IDS, type Furniture } from "./decor.ts";
import {
  FURNITURE_PRICES,
  MAX_OWNED,
  STARTER_STASH,
  THRIFT_FURNITURE,
  buyFurniture,
  placeOwned,
  spare,
  validateStash,
} from "./stash.ts";

const lamp = (cell: [number, number]): Furniture => ({
  id: "lamp",
  cell,
  rotation: 0,
});

test("every piece has a positive whole-coin price", () => {
  for (const id of FURNITURE_IDS) {
    const price = FURNITURE_PRICES[id];
    assert.ok(Number.isInteger(price) && price > 0, id);
  }
});

test("the Thrift Temple sells living, bed, plant and wall pieces only", () => {
  const sold = new Set(
    THRIFT_FURNITURE.map((id) => FURNITURE_CATALOG[id].group),
  );
  assert.deepEqual(
    [...sold].sort(),
    ["Bed and desk", "Living", "Plants and decor", "Wall"].sort(),
  );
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

test("buying charges once and adds one to the stash", () => {
  const price = FURNITURE_PRICES.armchair;
  const r = buyFurniture(price + 5, {}, "armchair");
  assert.deepEqual(r, { ok: true, coins: 5, stash: { armchair: 1 } });
  const again = buyFurniture(price, { armchair: 1 }, "armchair");
  assert.deepEqual(again, { ok: true, coins: 0, stash: { armchair: 2 } });
});

test("buying is refused when broke, at the cap, or for a piece the shop skips", () => {
  assert.deepEqual(buyFurniture(0, {}, "armchair"), {
    ok: false,
    reason: "broke",
  });
  assert.deepEqual(buyFurniture(99_999, { armchair: MAX_OWNED }, "armchair"), {
    ok: false,
    reason: "full",
  });
  assert.deepEqual(buyFurniture(99_999, {}, "fridge"), {
    ok: false,
    reason: "not-sold",
  });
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
