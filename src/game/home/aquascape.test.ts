// A home aquarium's appearance is allowlisted and its placement is bounded.
import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_AQUASCAPE,
  cleanAquascape,
  changeAquascape,
} from "./aquascape.ts";
import { validateHome } from "./home.ts";
import { placeFurniture, validateFurniture } from "./decor.ts";
import { buyFurniture } from "./furnitureShop.ts";

test("appearance choices survive home validation and discovery unlocks species", () => {
  const choice = {
    ...DEFAULT_AQUASCAPE,
    fish: "tetra",
    plants: false,
    lighting: "warm",
    hardscape: "stone",
  } as const;
  assert.equal(changeAquascape(choice, false), null);
  assert.deepEqual(changeAquascape(choice, true), choice);
  assert.deepEqual(validateHome({ aquascape: choice }).aquascape, choice);
  assert.equal(cleanAquascape({ ...choice, fish: "shark" }), undefined);
  assert.equal(cleanAquascape(null), undefined);
});
test("only one tank can be bought or placed in a home", () => {
  const first = buyFurniture(100, {}, "aquarium-tank");
  assert.ok(first.ok);
  assert.deepEqual(buyFurniture(100, first.stash, "aquarium-tank"), {
    ok: false,
    reason: "full",
  });
  const placed = placeFurniture([], "aquarium-tank", [0, 0], 0);
  assert.ok(placed);
  assert.equal(placeFurniture(placed, "aquarium-tank", [3, 0], 0), null);
  assert.equal(
    validateFurniture([
      ...placed,
      { id: "aquarium-tank", cell: [3, 0], rotation: 0 },
    ]).length,
    1,
  );
});
