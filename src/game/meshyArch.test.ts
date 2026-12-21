// fitArch scales an arch uniformly to a width or a height, and archLegs gives
// two leg footprints on either side of an opening exactly as wide as fitted.
import assert from "node:assert/strict";
import { test } from "node:test";
import { archLegs, fitArch } from "./meshyArch.ts";

const SHIPPED = { width: 4, depth: 1, height: 3, gap: 0.8 };
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

test("fitArch scales every dimension by one factor, from a width or a height", () => {
  const byWidth = fitArch(SHIPPED, { width: 2 });
  assert.deepEqual(byWidth.fit, { width: 2, depth: 0.5, height: 1.5 });
  assert.ok(near(byWidth.opening, 0.8));
  const byHeight = fitArch(SHIPPED, { height: 6 });
  assert.deepEqual(byHeight.fit, { width: 8, depth: 2, height: 6 });
  assert.ok(near(byHeight.opening, 3.2));
});

test("archLegs flank the opening and span the fitted width and depth", () => {
  const arch = fitArch(SHIPPED, { width: 2 });
  const [left, right] = archLegs([10, -5], arch);
  assert.ok(left && right);
  const xs = (leg: readonly (readonly [number, number])[]) =>
    leg.map(([x]) => x);
  const zs = (leg: readonly (readonly [number, number])[]) =>
    leg.map(([, z]) => z);
  // outer faces at the fitted width, inner faces at the opening
  assert.ok(near(Math.min(...xs(left)), 9));
  assert.ok(near(Math.max(...xs(left)), 9.6));
  assert.ok(near(Math.min(...xs(right)), 10.4));
  assert.ok(near(Math.max(...xs(right)), 11));
  assert.ok(near(Math.min(...zs(left)), -5.25));
  assert.ok(near(Math.max(...zs(right)), -4.75));
});
