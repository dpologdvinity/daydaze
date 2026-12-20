// Tests for the blackout scheduler: rare, at night only, inside its slot,
// with the power sagging and returning, and the same for every player.
import assert from "node:assert/strict";
import test from "node:test";
import {
  BLACKOUT_FLOOR,
  BLACKOUT_LENGTH,
  BLACKOUT_RAMP,
  BLACKOUT_SLOT,
  blackoutInto,
  blackoutOccurs,
  blackoutOffset,
  blackoutPower,
  blackoutSlotFrom,
  blackoutStart,
  emergencyFlicker,
  nextBlackoutIn,
} from "./blackout.ts";

const SLOT = blackoutSlotFrom(1000);

test("a blackout is rare and falls between 22:00 and 04:00 New York", () => {
  let nights = 0;
  for (let slot = 1000; slot < 1400; slot++) {
    if (!blackoutOccurs(slot)) continue;
    nights++;
    const o = blackoutOffset(slot);
    // the slot starts at 00:00 UTC; New York is 4 or 5 hours behind
    assert.ok(o >= 3 * 3600 && o + BLACKOUT_LENGTH <= 8 * 3600);
    assert.equal(blackoutOffset(slot), o);
  }
  assert.ok(nights > 40 && nights < 140, `${nights} in 400 days`);
  assert.ok(BLACKOUT_LENGTH / BLACKOUT_SLOT < 0.01);
});

test("blackoutInto is the seconds into the outage, or null outside it", () => {
  const start = blackoutStart(SLOT);
  assert.equal(blackoutInto(start - 1), null);
  assert.equal(blackoutInto(start), 0);
  assert.equal(blackoutInto(start + 60), 60);
  assert.equal(blackoutInto(start + BLACKOUT_LENGTH), null);
});

test("nextBlackoutIn counts down, is 0 during, and skips quiet nights", () => {
  const start = blackoutStart(SLOT);
  assert.equal(nextBlackoutIn(start - 10), 10);
  assert.equal(nextBlackoutIn(start + 5), 0);
  const after = start + BLACKOUT_LENGTH;
  const next = blackoutStart(blackoutSlotFrom(SLOT + 1));
  assert.equal(nextBlackoutIn(after), next - after);
});

test("the power sags, stays at the floor, and comes back", () => {
  const start = blackoutStart(SLOT);
  assert.equal(blackoutPower(start - 1), 1);
  assert.equal(blackoutPower(start), 1);
  const mid = blackoutPower(start + BLACKOUT_RAMP / 2);
  assert.ok(mid < 1 && mid > BLACKOUT_FLOOR);
  const low = blackoutPower(start + BLACKOUT_LENGTH / 2);
  assert.ok(Math.abs(low - BLACKOUT_FLOOR) < 1e-9);
  assert.ok(blackoutPower(start + BLACKOUT_LENGTH - 1) > BLACKOUT_FLOOR);
  assert.equal(blackoutPower(start + BLACKOUT_LENGTH), 1);
});

test("the emergency flicker stays in range and actually flickers", () => {
  const seen = new Set<number>();
  for (let i = 0; i < 200; i++) {
    const f = emergencyFlicker(i * 0.1);
    assert.ok(f >= 0.4 && f <= 1);
    seen.add(f);
  }
  assert.ok(seen.size > 20);
});
