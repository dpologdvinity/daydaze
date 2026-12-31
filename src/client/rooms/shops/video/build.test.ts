// Regression test for the video store's poster atlas (skyline.ts): skyline bars
// must stay inside their 192-tall cell (#1934).

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { skylineBar } from "./skyline.ts";

describe("skylineBar", () => {
  it("never extends past the cell bottom, for every poster and bar", () => {
    for (let i = 0; i < 16; i++)
      for (let k = 0; k < 8; k++) {
        const { top, height } = skylineBar(i, k, 192);
        assert.ok(height > 0);
        assert.ok(top + height <= 192, `poster ${i} bar ${k} overflows`);
      }
  });
  it("keeps the full 90px height when it fits", () => {
    assert.deepEqual(skylineBar(0, 0, 192), { top: 110, height: 82 });
    assert.equal(skylineBar(0, 1, 192).height, 90);
  });
});
