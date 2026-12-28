// Injury deadlines, treatment and untrusted saved data.
import { test } from "node:test";
import { strict as assert } from "node:assert";
import {
  injure,
  isInjured,
  limpAngle,
  treatInjury,
  validateInjury,
} from "./injury.ts";

test("serious injury expires and another impact extends recovery", () => {
  const first = injure({ endsAt: null }, 1000);
  assert.equal(isInjured(first, 1000), true);
  assert.equal(isInjured(first, first.endsAt ?? 0), false);
  assert.ok((injure(first, 2000).endsAt ?? 0) > (first.endsAt ?? 0));
  assert.ok((injure({ endsAt: 999999999 }, 1000).endsAt ?? 0) <= 1000 + 360000);
});

test("treatment costs once and cannot overdraw", () => {
  const injury = injure({ endsAt: null }, 1000);
  assert.equal(treatInjury(injury, 1000, 0), null);
  const treated = treatInjury(injury, 1000, 100);
  assert.ok(treated);
  assert.ok(treated.coins < 100);
  assert.ok((treated.injury.endsAt ?? 0) < (injury.endsAt ?? 0));
  assert.equal(treatInjury(treated.injury, 1000, treated.coins), null);
  assert.equal(treatInjury({ endsAt: null }, 1000, 100), null);
  assert.equal(treatInjury({ endsAt: 999 }, 1000, 100), null);
});

test("invalid saved injury is discarded", () => {
  for (const value of [null, {}, { endsAt: Infinity }, { endsAt: "10" }])
    assert.deepEqual(validateInjury(value), { endsAt: null });
  assert.deepEqual(validateInjury({ endsAt: 100 }), { endsAt: 100 });
});

test("limp is visible only while walking and respects reduced motion", () => {
  const injury = injure({ endsAt: null }, 1000);
  assert.notEqual(limpAngle(injury, 1000, true, false, Math.PI / 10), 0);
  assert.equal(limpAngle(injury, 1000, true, true, Math.PI / 10), 0);
  assert.equal(limpAngle(injury, 1000, false, false, Math.PI / 10), 0);
  assert.equal(limpAngle(injury, 999999, true, false, Math.PI / 10), 0);
});
