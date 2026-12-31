// Tests for the surf session store: the frame tick only wakes the panel when
// something it displays changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newRide } from "../../../../game/minigames/surf.ts";
import { samePanel, start, surfing, tick } from "./session.ts";

test("samePanel ignores sub-second motion but sees displayed changes", () => {
  const a = newRide(1);
  assert.equal(samePanel(a, { ...a, t: a.t + 0.01, x: a.x + 1 }), true);
  assert.equal(samePanel(a, { ...a, t: a.t + 1.5 }), false);
  assert.equal(samePanel(a, { ...a, tricks: 1 }), false);
  assert.equal(samePanel(a, { ...a, out: 0.1 }), false);
  assert.equal(samePanel(a, { ...a, charge: 1 }), false);
  assert.equal(samePanel(a, { ...a, state: "wiped" }), false);
});

test("tick advances the ride without notifying until the panel changes", () => {
  start();
  let wakes = 0;
  const off = surfing.subscribe(() => wakes++);
  const before = surfing.get().surf.t;
  tick(0.001);
  assert.equal(wakes, 0);
  assert.ok(surfing.get().surf.t > before);
  tick(2);
  assert.ok(wakes >= 1);
  off();
});
