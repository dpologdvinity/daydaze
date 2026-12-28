// The park's Meshy decor against the client's own layout: the midway cart fits
// the gap in the west line of booths, turned the way they are.
import assert from "node:assert/strict";
import test from "node:test";
import { MIDWAY_CART } from "../../../../game/venues/water/amusementParkDecor.ts";
import { BOOTHS } from "./layout.ts";

/** Kenney's stalls, 2.3x (Midway.tsx): 2.4 m across the counter, 2.76 m deep. */
const STALL = { across: 2.4, deep: 2.76 };

test("the midway cart is turned like the west booths and clear of each of them", () => {
  const { at, yaw, size } = MIDWAY_CART;
  const west = BOOTHS.filter((b) => b.at[0] < 0);
  assert.ok(west.length >= 3);
  for (const booth of west) {
    assert.equal(booth.rot, yaw, `${booth.sign} faces the way the cart does`);
    // booths face +x, so their counter runs along z and their depth along x
    const gap = Math.abs(booth.at[1] - at[1]) - (STALL.across + size.width) / 2;
    assert.ok(
      gap > 0.1,
      `${booth.sign} leaves ${gap.toFixed(2)} m to the cart`,
    );
  }
  // in line with the booths: the cart's body sits within their depth
  for (const booth of west)
    assert.ok(Math.abs(booth.at[0] - at[0]) < STALL.deep / 2, booth.sign);
});
