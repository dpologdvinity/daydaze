// The street event clock: it runs on rendered frames, so walker reactions and
// get-ups honor ?timescale and a single long frame cannot end a knockdown
// before any frame has drawn it (issue #373).
import assert from "node:assert/strict";
import { test } from "node:test";
import { mountedWalkers } from "../../world/cold.ts";
import { wallSeconds } from "../../../game/core/clock.ts";
import {
  PEDESTRIANS,
  pedestrianAt,
} from "../../../game/city/crowd/pedestrians.ts";
import {
  holdForFight,
  releaseFightWatcher,
} from "../../../game/city/traffic/streetKnocks.ts";
import {
  encounterPose,
  liveStreetPose,
  resetStreetClock,
  streetHits,
  streetSeconds,
  tickStreetClock,
  walkerState,
} from "./streetHits.ts";

test("streetSeconds returns wallSeconds when scale is 1", () => {
  resetStreetClock();
  const before = wallSeconds();
  const now = streetSeconds(1);
  const after = wallSeconds();
  assert.ok(now >= before && now <= after);
  tickStreetClock(10, 1);
  assert.ok(Math.abs(streetSeconds(1) - wallSeconds()) < 0.1);
});

test("live street positions track held fighters and preserve their shared state", (t) => {
  const index = 0;
  const previous = streetHits.walkers.get(index);
  t.after(() => {
    mountedWalkers.delete(index);
    if (previous) streetHits.walkers.set(index, previous);
    else streetHits.walkers.delete(index);
  });
  streetHits.walkers.delete(index);
  const time = 20;
  assert.equal(liveStreetPose(index, time), undefined);
  assert.equal(encounterPose(index, time), undefined);
  mountedWalkers.set(index, { x: 5, z: 4 });
  assert.deepEqual(encounterPose(index, time), { x: 5, z: 4, held: false });
  const walker = walkerState(index);
  assert.equal(walkerState(index), walker);
  const pedestrian = PEDESTRIANS[index];
  const pose = pedestrianAt(pedestrian, time);
  assert.ok(
    holdForFight(
      walker,
      pedestrian,
      time,
      [pose.x, pose.z],
      [pose.x + 1, pose.z],
    ),
  );
  const held = liveStreetPose(index, time + 5);
  assert.ok(held);
  assert.equal(held.held, true);
  assert.deepEqual(encounterPose(index, time + 5), { x: 5, z: 4, held: true });
  mountedWalkers.delete(index);
  assert.deepEqual(encounterPose(index, time + 5), held);
  assert.ok(Math.hypot(held.x - pose.x, held.z - pose.z) < 0.001);
  releaseFightWatcher(walker, time + 5);
  assert.equal(liveStreetPose(index, time + 6)?.held, false);
});

test("tickStreetClock advances by dt * scale and caps long frames", () => {
  resetStreetClock();
  const start = streetSeconds(0.05);
  // normal 60 Hz frame (1/60 ≈ 0.0167 s): advances by dt * 0.05
  tickStreetClock(0.02, 0.05);
  const t1 = streetSeconds(0.05);
  assert.ok(Math.abs(t1 - (start + 0.02 * 0.05)) < 1e-6);

  // long cold frame of 5 seconds: capped at 0.25 s * 0.05 = 0.0125 s
  tickStreetClock(5, 0.05);
  const t2 = streetSeconds(0.05);
  assert.ok(Math.abs(t2 - (t1 + 0.25 * 0.05)) < 1e-6);
  tickStreetClock(-1, 0.05);
  assert.equal(streetSeconds(0.05), t2);

  resetStreetClock();
  tickStreetClock(0, 0.05);
  assert.ok(Math.abs(streetSeconds(0.05) - wallSeconds()) < 0.1);
  resetStreetClock();
});
