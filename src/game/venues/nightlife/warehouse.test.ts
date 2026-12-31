// Warehouse bartender placement (#1917).

import assert from "node:assert/strict";
import test from "node:test";
import { BAR, BARTENDER_X, FLOOR_BOUNDS } from "./warehouse.ts";

test("Ren stands behind the pallet bar, inside the west wall", () => {
  assert.ok(BARTENDER_X < BAR.back, "behind the counter");
  assert.ok(BARTENDER_X > FLOOR_BOUNDS.x0, "inside the wall");
});
