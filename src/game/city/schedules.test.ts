// Opening hours use local city weekdays, including overnight windows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { serviceOpen, nextOpening, isServiceId } from "./schedules.ts";

test("weekly schedules carry a late shift into the next morning", () => {
  assert.equal(serviceOpen("skate-diner", 6, 23.9), true);
  assert.equal(serviceOpen("skate-diner", 0, 1.5), true);
  assert.equal(serviceOpen("skate-diner", 0, 2), false);
  assert.equal(serviceOpen("skate-diner", 1, 1), false);
  assert.equal(serviceOpen("salon", 1, 12), false);
  assert.deepEqual(nextOpening("salon", 1, 12), { weekday: 2, hour: 10 });
});
test("outdoor vendors have distinct hours and end-exclusive closure", () => {
  assert.equal(serviceOpen("ice-cream", 2, 9.99), false);
  assert.equal(serviceOpen("ice-cream", 2, 10), true);
  assert.equal(serviceOpen("ice-cream", 2, 20), false);
  assert.equal(serviceOpen("hot-dog", 2, 23.9), true);
  assert.equal(serviceOpen("hot-dog", 3, 0), false);
  assert.equal(serviceOpen("night-market", 3, 0.5), true);
  assert.equal(serviceOpen("night-market", 3, 1), false);
  assert.deepEqual(nextOpening("night-market", 3, 4), { weekday: 3, hour: 17 });
});

test("everyday and weekly shop hours use their displayed reopening day", () => {
  assert.equal(isServiceId("salon"), true);
  assert.equal(isServiceId("city"), false);
  assert.equal(isServiceId(undefined), false);
  assert.equal(serviceOpen("florist", 0, 8), false);
  assert.equal(serviceOpen("florist", 0, 9), true);
  assert.equal(serviceOpen("espresso-lab", 0, 7.5), false);
  assert.equal(serviceOpen("espresso-lab", 1, 7.5), true);
  assert.deepEqual(nextOpening("patisserie", 0, 20), { weekday: 2, hour: 8 });
});
