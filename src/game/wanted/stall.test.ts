// A foot officer stuck behind a prop is detected so dispatch can re-plan it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isStalled, STALL_MS, stallTime } from "./stall.ts";

test("an officer pinned behind an obstacle stalls after STALL_MS", () => {
  let ms = 0;
  for (let t = 0; t < STALL_MS; t += 100) {
    assert.equal(isStalled(ms), false);
    ms = stallTime(ms, 100, 0.5, 0, true);
  }
  assert.equal(isStalled(ms), true);
});

test("progress or lost sight resets the clock", () => {
  assert.equal(stallTime(1500, 100, 0.5, 0.4, true), 0);
  assert.equal(stallTime(1500, 100, 0.5, 0, false), 0);
  assert.equal(stallTime(1500, 100, 0, 0, true), 0);
});

test("sliding along a solid at under a quarter speed still counts", () => {
  assert.equal(stallTime(100, 100, 0.8, 0.1, true), 200);
});
