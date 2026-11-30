// Buying furniture at the Thrift Temple: prices, stock and the purchase rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FURNITURE_CATALOG, FURNITURE_IDS } from "./decor.ts";
import {
  FURNITURE_PRICES,
  THRIFT_FURNITURE,
  buyFurniture,
} from "./furnitureShop.ts";
import { MAX_OWNED } from "./stash.ts";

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
