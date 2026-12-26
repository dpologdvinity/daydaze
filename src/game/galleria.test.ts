// Shoppers on the Galleria's shared route get time to browse and room to pass.
import assert from "node:assert/strict";
import { test } from "node:test";
import { shopperAt } from "./galleria.ts";

test("both Galleria shoppers browse without catching or walking through each other", () => {
  const a = { x: 0, z: 0, yaw: 0, speed: 0 };
  const b = { ...a };
  const stops = [0, 0];
  for (let time = 0; time <= 180; time += 0.1) {
    shopperAt(0, time, a);
    shopperAt(1, time, b);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 2);
    if (!a.speed) stops[0]++;
    if (!b.speed) stops[1]++;
    assert.ok(a.speed || b.speed);
  }
  assert.ok(stops.every((count) => count > 100));
});

test("a shopper stands still facing the stores before walking on", () => {
  const now = { x: 0, z: 0, yaw: 0, speed: 0 };
  shopperAt(0, 0, now);
  const first = { ...now };
  shopperAt(0, 1, now);
  assert.deepEqual(now, first);
  assert.equal(now.speed, 0);
  assert.ok(Math.cos(now.yaw) < -0.9);
  shopperAt(0, 7, now);
  assert.ok(now.speed > 0.5);
});
