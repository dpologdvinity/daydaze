// Tests for the storm scheduler: rare, deterministic, inside its slot, with a
// ramp at each end and lightning that flashes only briefly.
import assert from "node:assert/strict";
import test from "node:test";
import { hash, hash2 } from "./hash.ts";
import {
  STORM_LENGTH,
  STORM_RAMP,
  STORM_SLOT,
  lightningAt,
  nextStormIn,
  stormInto,
  stormOccurs,
  stormOffset,
  stormSlotFrom,
  stormStart,
  stormStrength,
} from "./storm.ts";

const SLOT = stormSlotFrom(1000);

test("a storm is rare, and starts inside its slot", () => {
  let storms = 0;
  for (let slot = 1000; slot < 1400; slot++) {
    if (!stormOccurs(slot)) continue;
    storms++;
    const o = stormOffset(slot);
    assert.ok(o >= 0 && o + STORM_LENGTH <= STORM_SLOT);
    assert.equal(stormOffset(slot), o);
  }
  assert.ok(storms > 90 && storms < 150, `${storms} storms in 400 slots`);
  assert.ok(STORM_LENGTH / STORM_SLOT < 0.05);
});

test("stormInto is the seconds into the storm, or null outside it", () => {
  const start = stormStart(SLOT);
  assert.equal(stormInto(start - 1), null);
  assert.equal(stormInto(start), 0);
  assert.equal(stormInto(start + 30), 30);
  assert.equal(stormInto(start + STORM_LENGTH), null);
});

test("a slot without a storm is never live", () => {
  let quiet = 1000;
  while (stormOccurs(quiet)) quiet++;
  assert.equal(stormInto(quiet * STORM_SLOT + stormOffset(quiet) + 5), null);
});

test("nextStormIn counts down, is 0 during, and skips quiet slots", () => {
  const start = stormStart(SLOT);
  assert.equal(nextStormIn(start - 10), 10);
  assert.equal(nextStormIn(start + 5), 0);
  const after = start + STORM_LENGTH;
  const next = stormStart(stormSlotFrom(SLOT + 1));
  assert.equal(nextStormIn(after), next - after);
});

test("the storm builds, holds and clears", () => {
  const start = stormStart(SLOT);
  assert.equal(stormStrength(start - 1), 0);
  assert.equal(stormStrength(start), 0);
  assert.equal(stormStrength(start + STORM_RAMP / 2), 0.5);
  assert.equal(stormStrength(start + STORM_LENGTH / 2), 1);
  assert.ok(stormStrength(start + STORM_LENGTH - 1) < 0.1);
  assert.equal(stormStrength(start + STORM_LENGTH), 0);
});

test("lightning is brief and bright, in some windows only", () => {
  let lit = 0;
  let peak = 0;
  const n = 6000;
  for (let i = 0; i < n; i++) {
    const f = lightningAt(i * 0.1);
    assert.ok(f >= 0 && f <= 1);
    if (f > 0) lit++;
    peak = Math.max(peak, f);
  }
  assert.ok(peak > 0.9);
  assert.ok(lit > 0 && lit / n < 0.1, `flashing ${lit / n} of the time`);
  assert.equal(lightningAt(123.4), lightningAt(123.4));
});

test("hash2 is hash without the rest array", () => {
  for (let i = 0; i < 50; i++)
    assert.equal(hash2(i * 1.7, 6.02), hash(i * 1.7, 6.02));
});
