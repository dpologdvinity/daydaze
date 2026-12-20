// Tests for the celebrity sighting scheduler: one sighting per long slot, the
// star walking a short route and then standing to greet the crowd.
import assert from "node:assert/strict";
import test from "node:test";
import {
  CELEBRITY_LENGTH,
  CELEBRITY_SLOT,
  celebrityInto,
  celebrityOffset,
  celebrityStart,
  celebrityWhere,
  nextCelebrityIn,
} from "./celebrity.ts";

test("one sighting per slot, inside the slot, at varied offsets", () => {
  const offsets = new Set<number>();
  for (let slot = 1000; slot < 1040; slot++) {
    const o = celebrityOffset(slot);
    assert.ok(o >= 0 && o + CELEBRITY_LENGTH <= CELEBRITY_SLOT);
    assert.equal(celebrityOffset(slot), o);
    offsets.add(o);
  }
  assert.ok(offsets.size > 30);
  assert.ok(CELEBRITY_LENGTH / CELEBRITY_SLOT < 0.1);
});

test("celebrityInto is null outside the sighting", () => {
  const start = celebrityStart(1000);
  assert.equal(celebrityInto(start - 1), null);
  assert.equal(celebrityInto(start + 12), 12);
  assert.equal(celebrityInto(start + CELEBRITY_LENGTH), null);
});

test("nextCelebrityIn counts down and is zero while on", () => {
  const start = celebrityStart(1000);
  assert.equal(nextCelebrityIn(start - 4), 4);
  assert.equal(nextCelebrityIn(start + 1), 0);
  const after = start + CELEBRITY_LENGTH;
  assert.equal(nextCelebrityIn(after), celebrityStart(1001) - after);
});

test("the star walks, then stands still where the walk ends", () => {
  const a = celebrityWhere(1000, 1);
  const b = celebrityWhere(1000, 30);
  assert.notDeepEqual(a, b);
  const end1 = celebrityWhere(1000, CELEBRITY_LENGTH - 20);
  const end2 = celebrityWhere(1000, CELEBRITY_LENGTH - 1);
  assert.deepEqual(end1, end2);
  assert.deepEqual(celebrityWhere(1000, 30), celebrityWhere(1000, 30));
});
