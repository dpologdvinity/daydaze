// Tests for the flash mob scheduler: one short mob per long slot, at a varied
// minute, in a spot inside the plaza, the same for every player.
import assert from "node:assert/strict";
import test from "node:test";
import {
  FLASHMOB_LENGTH,
  FLASHMOB_SLOT,
  FLASHMOB_SPOTS,
  flashMobInto,
  flashMobOffset,
  flashMobSpot,
  flashMobStart,
  nextFlashMobIn,
} from "./flashMob.ts";

test("one mob per slot, inside the slot, at varied offsets", () => {
  const offsets = new Set<number>();
  for (let slot = 1000; slot < 1040; slot++) {
    const o = flashMobOffset(slot);
    assert.ok(o >= 0 && o + FLASHMOB_LENGTH <= FLASHMOB_SLOT);
    assert.equal(flashMobOffset(slot), o);
    offsets.add(o);
  }
  assert.ok(offsets.size > 30);
});

test("it is rare: under a tenth of the clock", () => {
  assert.ok(FLASHMOB_LENGTH / FLASHMOB_SLOT < 0.1);
});

test("flashMobInto is the seconds into the mob, or null outside it", () => {
  const start = flashMobStart(1000);
  assert.equal(flashMobInto(start - 1), null);
  assert.equal(flashMobInto(start), 0);
  assert.equal(flashMobInto(start + 30), 30);
  assert.equal(flashMobInto(start + FLASHMOB_LENGTH), null);
});

test("nextFlashMobIn counts down to the start and rolls to the next slot", () => {
  const start = flashMobStart(1000);
  assert.equal(nextFlashMobIn(start - 10), 10);
  assert.equal(nextFlashMobIn(start + 5), 0);
  const after = start + FLASHMOB_LENGTH;
  assert.equal(nextFlashMobIn(after), flashMobStart(1001) - after);
});

test("each slot's spot is one of the plaza spots", () => {
  for (let slot = 1000; slot < 1020; slot++)
    assert.ok(FLASHMOB_SPOTS.includes(flashMobSpot(slot)));
});
