// Petal & Stem: the Meshy Night-Bloom Fan stands on the wrapping counter, clear
// of the bouquet, the clerk and the counter's own props, and the way from the
// door to the bouquet buckets and the counter front stays open.
import assert from "node:assert/strict";
import { test } from "node:test";
import { areaOf, isBlocked } from "../../world/area.ts";
import {
  BUCKETS,
  BOUQUET_SPOT,
  CLERK,
  COUNTER,
  COUNTER_TOP,
  FAN,
  SPAWN,
} from "./floristShop.ts";
import { ROOMS } from "../../core/rooms.ts";
import type { Vec2 } from "../../world/walk.ts";

const area = areaOf(ROOMS.florist);
const clear = (a: Vec2, b: Vec2): boolean => {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (isBlocked(area, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]))
      return false;
  }
  return true;
};

test("the fan's base stands on the counter top", () => {
  const [x, z] = FAN.at;
  assert.ok(x - FAN.width / 2 > COUNTER.x0 && x + FAN.width / 2 < COUNTER.x1);
  assert.ok(z - FAN.depth / 2 > COUNTER.z0 && z + FAN.depth / 2 < COUNTER.z1);
  // the counter is solid there, so the fan needs no blocker of its own
  assert.ok(isBlocked(area, [x, z]));
});

test("the fan leaves the bouquet, the clerk and the kraft spindle clear", () => {
  const left = FAN.at[0] - FAN.width / 2;
  const right = FAN.at[0] + FAN.width / 2;
  // the bouquet on the counter is about 0.6 m across
  assert.ok(left > BOUQUET_SPOT[0] + 0.3);
  // the clerk stands to the left of the fan, who stays visible
  assert.ok(left > CLERK[0] + 0.3);
  // the kraft roll's left edge (spindle at 1.85, radius 0.24)
  assert.ok(right < 1.85 - 0.24);
});

test("the fan fits under the shop's 3.2 m ceiling and the dried-bunch beam", () => {
  assert.ok(COUNTER_TOP + 0.015 + FAN.height < 2.8);
});

test("the door, the buckets and the counter front stay reachable", () => {
  assert.ok(clear(SPAWN, [0, -2.7]));
  for (const { at } of BUCKETS) {
    const near: Vec2 = [at[0] + (at[0] < 0 ? 0.9 : -0.9), at[1]];
    assert.ok(clear(SPAWN, near), `bucket at ${at}`);
  }
});
