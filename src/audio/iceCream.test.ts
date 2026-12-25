// The recorded truck jingle fades with distance.
import { test } from "node:test";
import assert from "node:assert/strict";
import { jingleLevel } from "./iceCream.ts";
test("jingle attenuation is bounded, monotone and silent beyond earshot", () => {
  assert.equal(jingleLevel(0), 0.35);
  assert.ok(jingleLevel(5) > jingleLevel(20));
  assert.ok(jingleLevel(20) > jingleLevel(40));
  for (const d of [60, 1000, NaN, Infinity, -1])
    assert.equal(jingleLevel(d), 0);
});
