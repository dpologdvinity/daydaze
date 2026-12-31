// Tests for the regulation sign plate geometry.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CELL_W, SIZES, artFrameHeight } from "./regulationSignSizes.ts";

describe("artFrameHeight", () => {
  it("gives the ONE WAY frame the wide plate's 3:1 aspect", () => {
    assert.ok(Math.abs(CELL_W / artFrameHeight(2) - 3) < 1e-9);
  });
  it("matches every plate's aspect", () => {
    SIZES.forEach(([pw, ph], i) => {
      assert.ok(Math.abs(CELL_W / artFrameHeight(i) - pw / ph) < 1e-9);
    });
  });
  it("falls back to the default plate for an unknown index", () => {
    assert.equal(artFrameHeight(99), (CELL_W * 0.45) / 0.3);
  });
});
