// Regression checks for the procedural toon avatar's hair shape and distance twin.
import assert from "node:assert/strict";
import test from "node:test";
import { farGeometry, hairGeometry } from "./dollGeometry.ts";

test("curled twin tails fall from both high ties in the toon avatar", () => {
  const hair = hairGeometry("curl-tails").main;
  const far = farGeometry(hair);
  const buns = hairGeometry("buns").main;
  assert.notEqual(hair, buns);
  assert.notEqual(far, hair);
  for (const geometry of [hair, far]) {
    const positions = geometry.getAttribute("position");
    const sides = new Set<number>();
    for (let i = 0; i < positions.count; i++) {
      if (positions.getY(i) < -0.49) sides.add(Math.sign(positions.getX(i)));
    }
    assert.deepEqual([...sides].sort(), [-1, 1]);
  }
  assert.ok(
    far.getAttribute("position").count < hair.getAttribute("position").count,
  );
});
