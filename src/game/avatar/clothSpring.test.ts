// The secondary-motion solver: it trails its driver, stays bounded, and
// behaves the same at different render rates.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ClothSpring } from "./clothSpring.ts";

test("the two links trail a change and settle at the driven position", () => {
  const spring = new ClothSpring();
  spring.step(1 / 60, 0.5);
  assert.ok(spring.middle > spring.tip && spring.tip > 0);
  for (let i = 0; i < 180; i++) spring.step(1 / 60, 0.5);
  assert.ok(Math.abs(spring.middle - 0.5) < 0.001);
  assert.ok(Math.abs(spring.tip - 0.5) < 0.001);
  spring.step(1 / 60, 0);
  assert.ok(spring.tip > 0.49);
  for (let i = 0; i < 180; i++) spring.step(1 / 60, 0);
  assert.ok(Math.abs(spring.tip) < 0.001);
});

test("the fixed steps agree at 30 and 120 Hz", () => {
  const slow = new ClothSpring();
  const fast = new ClothSpring();
  for (let i = 0; i < 30; i++) slow.step(1 / 30, 0.3);
  for (let i = 0; i < 120; i++) fast.step(1 / 120, 0.3);
  assert.equal(slow.middle, fast.middle);
  assert.equal(slow.tip, fast.tip);
});

test("long pauses, reversal, bad inputs and a reset cannot launch cloth", () => {
  const spring = new ClothSpring();
  for (let i = 0; i < 60; i++) {
    spring.step(1, i % 2 ? 100 : -100);
    assert.ok(Math.abs(spring.middle) <= 1);
    assert.ok(Math.abs(spring.tip) <= 1);
  }
  const previous = spring.tip;
  spring.step(0, 1);
  spring.step(-1, 1);
  spring.step(NaN, 1);
  spring.step(1 / 60, Infinity);
  assert.equal(spring.tip, previous);
  spring.reset();
  assert.equal(spring.middle, 0);
  assert.equal(spring.tip, 0);
  spring.step(1 / 60, 0);
  assert.equal(spring.tip, 0);
});
