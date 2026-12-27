// Thrift Temple: the Meshy Orchid Rail stands against the back wall, its base
// plates and bar are blockers that match the model, and the way in, the
// pedestal, the counter and the fitting rooms stay reachable.
import assert from "node:assert/strict";
import { test } from "node:test";
import { areaOf, isBlocked } from "../../world/area.ts";
import { ROOMS } from "../../core/rooms.ts";
import {
  BOUNDS,
  CLERK,
  EXIT,
  FITTING,
  ORCHID_RAIL,
  ORCHID_RAIL_BLOCKERS,
  PEDESTAL,
  ROUND_RACKS,
  ROUND_RACK_RADIUS,
  SPAWN,
} from "./thriftTemple.ts";
import type { Vec2 } from "../../world/walk.ts";

const area = areaOf(ROOMS["thrift-temple"]);
const blocked = (at: Vec2) => isBlocked(area, at);
const clear = (a: Vec2, b: Vec2): boolean => {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05);
  for (let i = 0; i < steps + 1; i++) {
    const t = i / steps;
    if (blocked([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]))
      return false;
  }
  return true;
};

test("the rail's two base plates and its bar are blockers inside the floor", () => {
  const [x, z] = ORCHID_RAIL.at;
  const s = ORCHID_RAIL.scale;
  // model: plates 0.6..0.75 m out from the middle, 0.81 m deep; bar 0.2 m thick
  assert.equal(ORCHID_RAIL_BLOCKERS.length, 3);
  assert.ok(blocked([x - 0.675 * s, z - 0.4 * s]));
  assert.ok(blocked([x + 0.675 * s, z + 0.4 * s]));
  assert.ok(blocked([x, z]));
  // the open floor in front of the bar, between the plates' reach, is not
  assert.ok(!blocked([x, z + 0.41 * s + 0.4]));
  for (const b of ORCHID_RAIL_BLOCKERS)
    for (const [bx, bz] of b)
      assert.ok(
        bx > BOUNDS.x0 && bx < BOUNDS.x1 && bz > BOUNDS.z0 && bz < BOUNDS.z1,
      );
});

test("the rail stands under the ceiling and clear of the neighbors", () => {
  const [x, z] = ORCHID_RAIL.at;
  const s = ORCHID_RAIL.scale;
  // 1.8 m model under the 2.9 m ceiling, below the 2.55 m neon sign
  assert.ok(1.8 * s < 2.55);
  // the plates leave a body's width to the fitting rooms, and the wall behind
  assert.ok(x + 0.766 * s < FITTING.x0 - 0.5);
  assert.ok(z - 0.41 * s > BOUNDS.z0);
  assert.ok(Math.hypot(x - PEDESTAL[0], z - PEDESTAL[1]) > 2.5);
  for (const r of ROUND_RACKS)
    assert.ok(Math.hypot(x - r.x, z - r.z) > ROUND_RACK_RADIUS + 1.5);
});

test("the way in, the pedestal, the counter, the fitting rooms and the rail's front stay reachable", () => {
  const [x, z] = ORCHID_RAIL.at;
  const front: Vec2 = [x, z + 0.41 * ORCHID_RAIL.scale + 0.45];
  for (const at of [SPAWN, EXIT, front]) assert.ok(!blocked(at));
  // down the nave's middle aisle, past the pedestal, then along the back wall
  const walk = (route: Vec2[]) =>
    route.slice(1).forEach((p, i) => {
      assert.ok(clear(route[i] ?? SPAWN, p), `leg ${i} to ${p}`);
    });
  walk([SPAWN, [0, -3.2], [1.3, -4.8], [1.3, front[1]], front]);
  walk([SPAWN, [0, -3.2], [1.3, -4.8], [1.3, -6], [FITTING.x0 - 0.5, -6]]);
  // the queue at the counter and the find of the day, from the west side
  walk([SPAWN, [0, -3.2], [-1.3, -4.8], [-1.3, -6], [CLERK[0] + 2.2, -6]]);
  walk([SPAWN, [0, -3.2], [PEDESTAL[0], PEDESTAL[1] + 1.3]]);
});
