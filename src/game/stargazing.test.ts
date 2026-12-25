// Sky journal sightings only count when the simulated sky is suitable.
import test from "node:test";
import assert from "node:assert/strict";
import {
  SKY_TARGETS,
  cleanSkyJournal,
  observeSky,
  skyAvailable,
  skyComplete,
} from "./stargazing.ts";

test("only a clear night exposes the telescope's targets", () => {
  assert.deepEqual(skyAvailable({ hour: 12, rain: 0, day: 3 }), []);
  assert.deepEqual(skyAvailable({ hour: 23, rain: 0.7, day: 3 }), []);
  const early = skyAvailable({ hour: 21, rain: 0, day: 3 });
  const late = skyAvailable({ hour: 3, rain: 0, day: 3 });
  assert.ok(early.includes("orion"));
  assert.ok(!early.includes("lyra"));
  assert.ok(late.includes("lyra"));
});

test("meteor nights and repeat sightings have bounded permanent credit", () => {
  const empty = cleanSkyJournal(null);
  const clear = { hour: 23, rain: 0, day: 3 };
  assert.equal(observeSky(empty, "meteor", { ...clear, day: 2 }), empty);
  const found = observeSky(empty, "meteor", clear);
  assert.deepEqual(found, ["meteor"]);
  assert.equal(observeSky(found, "meteor", clear), found);
  assert.deepEqual(cleanSkyJournal(["meteor", "meteor", "fake", 5]), [
    "meteor",
  ]);
  assert.equal(skyComplete(found), false);
  assert.equal(skyComplete(SKY_TARGETS.map((target) => target.id)), true);
});
