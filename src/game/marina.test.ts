// Starboard Marina's Meshy decor: its footprints block the player, and the
// walks from the gate to the bar, the benches and the end of the dock stay open.
import assert from "node:assert/strict";
import test from "node:test";
import { areaOf, isBlocked } from "./area.ts";
import {
  BAR_STOOLS,
  BENCH_SEATS,
  EXIT,
  FISH_SPOT,
  MARINA_DECOR,
  SPAWN,
} from "./marina.ts";
import { ROOMS } from "./rooms.ts";
import type { Vec2 } from "./walk.ts";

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
  for (const at of [SPAWN, EXIT, FISH_SPOT, ...BENCH_SEATS, ...BAR_STOOLS]) {
    assert.ok(!blocked(at), String(at));
  }
});

test("the long dock stays walkable past the gauge and the trophy", () => {
  for (let z = 2; z >= FISH_SPOT[1]; z -= 0.1) {
    for (const x of [-0.4, 0, 0.4]) assert.ok(!blocked([x, z]), `${x},${z}`);
  }
});
