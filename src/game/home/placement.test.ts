// Placing owned furniture: spare counts and placing only what you have.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Furniture } from "./decor.ts";
import { placeOwned, spare } from "./placement.ts";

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
