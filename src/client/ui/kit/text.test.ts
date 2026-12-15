// Tests for the UI kit's pure text helpers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { formatCount, joinClass, LABEL_MAX, truncateLabel } from "./text.ts";

test("truncateLabel keeps short labels whole", () => {
  assert.equal(truncateLabel("Hail a taxi"), "Hail a taxi");
  assert.equal(truncateLabel("a".repeat(LABEL_MAX)), "a".repeat(LABEL_MAX));
});

test("truncateLabel cuts long labels to the limit with an ellipsis", () => {
  const out = truncateLabel("Order a very long coffee name here", 22);
  assert.equal(Array.from(out).length, 22);
  assert.ok(out.endsWith("…"));
  assert.equal(out, "Order a very long cof…");
});

test("truncateLabel never splits an emoji and drops trailing space", () => {
  assert.equal(truncateLabel("abc ghost", 5), "abc…");
  assert.equal(truncateLabel("😀😀😀😀", 3), "😀😀…");
});

test("formatCount caps big numbers and clamps negatives", () => {
  assert.equal(formatCount(3), "3");
  assert.equal(formatCount(99), "99");
  assert.equal(formatCount(100), "99+");
  assert.equal(formatCount(-4), "0");
  assert.equal(formatCount(2.9), "2");
});

test("joinClass skips falsy parts", () => {
  assert.equal(joinClass("a", false, undefined, null, "b"), "a b");
  assert.equal(joinClass(), "");
});
