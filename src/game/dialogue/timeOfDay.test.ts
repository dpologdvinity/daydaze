// timeOfDayAt: the four boundaries, midnight wrap, and every part reachable.
import assert from "node:assert/strict";
import test from "node:test";
import { timeOfDayAt } from "./timeOfDay.ts";
import { TIME_OF_DAY_IDS } from "./types.ts";

test("the day splits at 5, 12, 17 and 21", () => {
  assert.equal(timeOfDayAt(4.99), "late-night");
  assert.equal(timeOfDayAt(5), "morning");
  assert.equal(timeOfDayAt(11.99), "morning");
  assert.equal(timeOfDayAt(12), "afternoon");
  assert.equal(timeOfDayAt(16.99), "afternoon");
  assert.equal(timeOfDayAt(17), "evening");
  assert.equal(timeOfDayAt(20.99), "evening");
  assert.equal(timeOfDayAt(21), "late-night");
});

test("hours wrap at midnight and every part of the day is reachable", () => {
  assert.equal(timeOfDayAt(0), "late-night");
  assert.equal(timeOfDayAt(24), "late-night");
  assert.equal(timeOfDayAt(29), "morning");
  assert.equal(timeOfDayAt(-1), "late-night");
  const seen = new Set<string>();
  for (let h = 0; h < 24; h += 0.5) seen.add(timeOfDayAt(h));
  assert.deepEqual([...seen].sort(), [...TIME_OF_DAY_IDS].sort());
});
