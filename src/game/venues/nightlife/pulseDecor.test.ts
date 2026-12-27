// Pulse's Meshy decor: the portal's footings block the walker, and the street
// door, the dance floor, the bar approach and the DJ's front stay reachable.
import assert from "node:assert/strict";
import test from "node:test";
import { areaOf, isBlocked } from "../../world/area.ts";
import { BLOCKERS, PULSE_DECOR } from "./pulseDecor.ts";
import { ROOMS } from "../../core/rooms.ts";
import type { Vec2 } from "../../world/walk.ts";

const room = ROOMS.pulse;
const area = areaOf(room);
const blocked = (at: Vec2) => isBlocked(area, at);

/** Walks a straight line in 0.05 m steps; true if the body never touches a blocker. */
const clear = ([x0, z0]: Vec2, [x1, z1]: Vec2): boolean => {
  const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.05);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (blocked([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t])) return false;
  }
  return true;
};

test("the portal's footings are the room's blockers", () => {
  assert.equal(room.blockers?.length, BLOCKERS.length);
  const [px, pz] = PULSE_DECOR.portal.at;
  assert.ok(blocked([px + 1.2, pz]));
  assert.ok(blocked([px - 1.2, pz]));
});

test("the spawn, the street door and the dance floor are not blocked", () => {
  assert.ok(!blocked(room.spawn.position));
  for (const portal of room.portals) assert.ok(!blocked(portal.position));
  assert.ok(!blocked([0, 1.2]));
});

test("the player walks from the street door through the portal to the dance floor", () => {
  const door = room.portals[0];
  assert.ok(door);
  assert.ok(clear(door.position, [0, 4.9]));
  assert.ok(clear([0, 4.9], room.spawn.position));
  assert.ok(clear(room.spawn.position, [0, 1.2]));
});

test("the walk to the bar and to the DJ's front stays open past the portal", () => {
  // the bar runs down the left wall (x = -5.9), the DJ rail is at z = -3.7
  assert.ok(clear([-4.8, 4.8], [-4.8, 0]));
  assert.ok(clear(room.spawn.position, [-4.8, 0.5]));
  assert.ok(clear([0, 1.2], [0, -3.2]));
});
