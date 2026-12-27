// The Violet Hour's Meshy vitrine: a blocker against the east wall that leaves
// the vestibule, the dance floor and the regulars' corner reachable.
import assert from "node:assert/strict";
import { test } from "node:test";
import { areaOf, isBlocked } from "../../world/area.ts";
import { BLOCKERS, VITRINE } from "./violetHourDecor.ts";
import { ROOMS } from "../../core/rooms.ts";
import type { Vec2 } from "../../world/walk.ts";

const room = ROOMS["violet-hour"];
const area = areaOf(room);
const blocked = (at: Vec2) => isBlocked(area, at);
const clear = (a: Vec2, b: Vec2): boolean => {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (blocked([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]))
      return false;
  }
  return true;
};

test("the vitrine's footprint is the room's blocker", () => {
  assert.equal(room.blockers, BLOCKERS);
  assert.ok(blocked(VITRINE.at));
});

test("the vitrine stands against the east wall, out of the walkable floor", () => {
  const xs = (BLOCKERS[0] ?? []).map(([x]) => x);
  // the wall's inner face is at x = 6
  assert.ok(Math.max(...xs) <= 6);
  const floorEdge = Math.max(...room.walkable.map(([x]) => x));
  assert.ok(Math.min(...xs) > floorEdge);
});

test("the street door, the dance floor and the corner table stay reachable", () => {
  const door = room.portals[0];
  assert.ok(door);
  const dance: Vec2 = [-1, 1.4];
  const corner: Vec2 = [-3.4, 3.6];
  for (const at of [room.spawn.position, door.position, dance, corner])
    assert.ok(!blocked(at));
  assert.ok(clear(door.position, room.spawn.position));
  assert.ok(clear(room.spawn.position, dance));
  assert.ok(clear(room.spawn.position, corner));
  // along the whole east edge of the floor, past the vitrine's bay
  for (let z = -3; z <= 5.2; z += 0.1) assert.ok(!blocked([3.0, z]));
});
