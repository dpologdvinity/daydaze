// Pure tests for chemical rush sensory dilation, handling hazards, and
// overload risk under high heat.
import { test } from "node:test";
import assert from "node:assert/strict";
import { soberMeters } from "./substances.ts";
import { applyRushInput, computeRush, NO_RUSH, writeRush } from "./rush.ts";

test("sober or disabled factor returns exact neutral NO_RUSH", () => {
  assert.deepEqual(computeRush(soberMeters(), 0, 1, false), NO_RUSH);
  assert.deepEqual(computeRush(soberMeters(), 5, 1, false), NO_RUSH);

  const high = soberMeters();
  high.cocaine = { level: 1, phase: "peak", strain: "hybrid" };
  assert.deepEqual(computeRush(high, 5, 0, false), NO_RUSH);
  assert.deepEqual(computeRush(high, 5, Number.NaN, false), NO_RUSH);
});

test("cocaine rush dilates timescale, widens FOV, adds chroma, and spikes steer sensitivity", () => {
  const m = soberMeters();
  m.cocaine = { level: 1, phase: "peak", strain: "hybrid" };

  const full = computeRush(m, 0, 1, false);
  assert.equal(full.timescale, 0.85);
  assert.equal(full.fovDelta, 25);
  assert.equal(full.chroma, 1);
  assert.equal(full.steerScale, 1.35);
  assert.equal(full.accelScale, 1);
  assert.equal(full.sirenLevel, 0);
  assert.equal(full.overload, 0);

  // half factor scales effects proportionally
  const half = computeRush(m, 0, 0.5, false);
  assert.ok(half.timescale > 0.85 && half.timescale < 1);
  assert.ok(half.fovDelta > 0 && half.fovDelta < 25);
  assert.ok(half.steerScale > 1 && half.steerScale < 1.35);

  // reduced motion keeps handling & static chroma, drops FOV motion shift
  const calm = computeRush(m, 0, 1, true);
  assert.equal(calm.fovDelta, 0);
  assert.equal(calm.steerScale, 1.35);
  assert.equal(calm.chroma, 0.5);
});

test("acid and trip add subtle road shift, phantom siren, and saturation bloom", () => {
  const m = soberMeters();
  m.acid = { level: 0.8, phase: "peak", strain: "hybrid" };

  const r = computeRush(m, 0, 1, false);
  assert.ok(r.roadShift > 0);
  assert.ok(r.sirenLevel > 0);
  assert.ok(r.saturationBoost > 0);

  // mushrooms (trip) trigger the same class of effect
  const trip = soberMeters();
  trip.trip = { level: 0.6, phase: "peak", strain: "hybrid" };
  const rt = computeRush(trip, 0, 1, false);
  assert.ok(rt.roadShift > 0);
  assert.ok(rt.sirenLevel > 0);
  assert.ok(rt.saturationBoost > 0);

  // reduced motion stops road shifting but keeps color bloom & audio
  const calm = computeRush(m, 0, 1, true);
  assert.equal(calm.roadShift, 0);
  assert.ok(calm.saturationBoost > 0);
  assert.ok(calm.sirenLevel > 0);
});

test("weed slows acceleration and smooths camera damping", () => {
  const m = soberMeters();
  m.high = { level: 1, phase: "peak", strain: "indica" };

  const r = computeRush(m, 0, 1, false);
  assert.equal(r.accelScale, 0.75);
  assert.equal(r.cameraDamp, 0.55);
  assert.equal(r.steerScale, 1);
  assert.equal(r.overload, 0);
});

test("overload risk activates only when high substance combines with high heat", () => {
  const m = soberMeters();
  m.cocaine = { level: 0.9, phase: "peak", strain: "hybrid" };

  // low heat: no overload
  assert.equal(computeRush(m, 2, 1, false).overload, 0);
  assert.equal(computeRush(m, 3, 1, false).overload, 0);

  // 4 stars: partial overload; 5 stars + max substance: full overload
  const four = computeRush(m, 4, 1, false);
  assert.ok(four.overload > 0 && four.overload < 1);
  assert.ok(four.overloadFade > 0);

  m.cocaine.level = 1;
  const five = computeRush(m, 5, 1, false);
  assert.equal(five.overload, 1);
  assert.ok(five.overloadFade > four.overloadFade);

  // mild substance even at 5 stars: no overload
  const mild = soberMeters();
  mild.high = { level: 0.4, phase: "comeup", strain: "hybrid" };
  assert.equal(computeRush(mild, 5, 1, false).overload, 0);

  // reduced motion caps overload darkening gently (never flashes)
  const calm = computeRush(m, 5, 1, true);
  assert.equal(calm.overload, 1);
  assert.ok(calm.overloadFade > 0 && calm.overloadFade <= 0.35);
});

test("writeRush writes in place and applyRushInput scales throttle without mutating input", () => {
  const m = soberMeters();
  m.high = { level: 1, phase: "peak", strain: "hybrid" };
  m.cocaine = { level: 1, phase: "peak", strain: "hybrid" };
  const target = { ...NO_RUSH };
  const ret = writeRush(m, 5, 1, false, target);
  assert.equal(ret, target);
  assert.equal(target.accelScale, 0.75);
  assert.equal(target.steerScale, 1.35);

  const input = { throttle: 1, brake: 0.5, steer: -1 };
  const out = { throttle: 0, brake: 0, steer: 0 };
  applyRushInput(input, target, out);
  assert.deepEqual(input, { throttle: 1, brake: 0.5, steer: -1 });
  assert.deepEqual(out, { throttle: 0.75, brake: 0.5, steer: -1 });

  // non-finite heatStars and steer sanitize cleanly
  assert.equal(computeRush(m, Number.NaN, 1, false).overload, 0);
  assert.equal(computeRush(m, -2, 1, false).overload, 0);
  applyRushInput({ throttle: 1, brake: 0, steer: Number.NaN }, target, out);
  assert.equal(out.steer, 0);
  applyRushInput({ throttle: 1, brake: 0, steer: 2 }, target, out);
  assert.equal(out.steer, 1);
  applyRushInput({ throttle: 1, brake: 0, steer: -2 }, target, out);
  assert.equal(out.steer, -1);
});
