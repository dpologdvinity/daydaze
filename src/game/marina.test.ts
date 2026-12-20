// Starboard Marina's Meshy decor: its footprints block the player, and the
// walks from the gate to the bar, the benches and the end of the dock stay open.
import assert from "node:assert/strict";
import test from "node:test";
import { areaOf, isBlocked } from "./area.ts";
import {
  BAR_STOOLS,
  BENCH_SEATS,
  CROSS,
  EXIT,
  FISH_SPOT,
  MARINA_DECOR,
  SPAWN,
} from "./marina.ts";
import { ROOMS } from "./rooms.ts";
import type { Vec2 } from "./walk.ts";
import { GANGWAY_AT } from "./yacht.ts";

const area = areaOf(ROOMS.marina);
const blocked = (at: Vec2) => isBlocked(area, at);

test("every decor piece blocks the player at its center", () => {
  const gz = MARINA_DECOR.gateway.at[1];
  assert.ok(blocked([-1.4, gz]));
  assert.ok(blocked([1.4, gz]));
  assert.ok(blocked(MARINA_DECOR.monument.at));
  assert.ok(blocked(MARINA_DECOR.gauge.at));
  assert.ok(blocked(MARINA_DECOR.trophy.at));
});

test("the gateway leaves the exit lane open and the key spots clear", () => {
  for (let z = EXIT[1]; z >= SPAWN[1] - 4; z -= 0.1) {
    for (const x of [-0.4, 0, 0.4]) assert.ok(!blocked([x, z]), `${x},${z}`);
  }
  // the opening is wider than the body: a body-width walker at the edge clears it
  assert.ok(!blocked([0.5, MARINA_DECOR.gateway.at[1]]));
  assert.ok(blocked([0.6, MARINA_DECOR.gateway.at[1]]));
  for (const at of [
    SPAWN,
    EXIT,
    GANGWAY_AT,
    FISH_SPOT,
    ...BENCH_SEATS,
    ...BAR_STOOLS,
  ]) {
    assert.ok(!blocked(at), String(at));
  }
});

test("the long dock stays walkable past the gauge and the trophy", () => {
  for (let z = 2; z >= FISH_SPOT[1]; z -= 0.1) {
    for (const x of [-0.4, 0, 0.4]) assert.ok(!blocked([x, z]), `${x},${z}`);
  }
});

test("the yacht gangway and cross-dock yacht routes stay walkable", () => {
  // Spawn down the landing and long dock to the Starlight yacht gangway
  for (let z = SPAWN[1]; z >= GANGWAY_AT[1]; z -= 0.25) {
    assert.ok(!blocked([0, z]), `0,${z}`);
  }
  // Across the cross dock toward both moored yacht berths
  const midZ = (CROSS.z0 + CROSS.z1) / 2;
  for (let x = CROSS.x0 + 0.5; x <= CROSS.x1 - 0.5; x += 0.25) {
    assert.ok(!blocked([x, midZ]), `${x},${midZ}`);
  }
});

test("landing routes from spawn to the bar and benches clear the decor", () => {
  // Step forward from spawn into the landing (z = 6.4) before turning toward
  // the bar or benches so the route doesn't clip the gateway pillars.
  for (const [tx, tz] of [...BAR_STOOLS, ...BENCH_SEATS]) {
    const waypoints: Vec2[] = [SPAWN, [0, 6.4], [tx, 6.4], [tx, tz]];
    for (let w = 0; w < waypoints.length - 1; w++) {
      const [ax, az] = waypoints[w];
      const [bx, bz] = waypoints[w + 1];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const x = ax + (bx - ax) * t;
        const z = az + (bz - az) * t;
        assert.ok(!blocked([x, z]), `${x.toFixed(2)},${z.toFixed(2)}`);
      }
    }
  }
});
