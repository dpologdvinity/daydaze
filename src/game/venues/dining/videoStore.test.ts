// Rewind Video: the Meshy Laserdisc Crescent stands at the south end of the
// middle-left gondola, its footprint is a blocker that matches the model, and
// the aisles, the counter, the trivia spot and the browsers' places stay open.
import assert from "node:assert/strict";
import { test } from "node:test";
import { areaOf, isBlocked } from "../../world/area.ts";
import { ROOMS } from "../../core/rooms.ts";
import {
  BOUNDS,
  CLERK,
  EXIT,
  MOON_DISPLAY,
  MOON_DISPLAY_BLOCKERS,
  SHELVES,
  SPAWN,
  TRIVIA_SPOT,
} from "./videoStore.ts";
import type { Vec2 } from "../../world/walk.ts";

const area = areaOf(ROOMS["video-store"]);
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

test("the display's base is a blocker at the gondola's south end, inside the floor", () => {
  const [x, z] = MOON_DISPLAY.at;
  const gondola = SHELVES[1];
  assert.ok(gondola);
  assert.equal(gondola.x, x);
  assert.ok(z > gondola.z1);
  assert.ok(blocked([x, z]));
  // the model's base is 0.9 m wide and 0.45 m deep before scaling
  assert.ok(blocked([x - 0.4 * MOON_DISPLAY.scale, z]));
  assert.ok(blocked([x + 0.4 * MOON_DISPLAY.scale, z]));
  for (const b of MOON_DISPLAY_BLOCKERS)
    for (const [bx, bz] of b)
      assert.ok(
        bx > BOUNDS.x0 && bx < BOUNDS.x1 && bz > BOUNDS.z0 && bz < BOUNDS.z1,
      );
});

test("the display fits under the 3 m ceiling and below the wall signs", () => {
  assert.ok(1.6 * MOON_DISPLAY.scale < 2.5);
});

test("both aisles beside the display are wide enough for two bodies", () => {
  const [x] = MOON_DISPLAY.at;
  const half = 0.52 * MOON_DISPLAY.scale;
  const west = SHELVES[0];
  const east = SHELVES[2];
  assert.ok(west && east);
  // aisle west of the endcap, to the first gondola; east of it, to the third
  assert.ok(x - half - (west.x + 0.45) > 1.2);
  assert.ok(east.x - 0.45 - (x + half) > 1.2);
});

test("the door, the counter, the trivia spot and the browsers stay reachable", () => {
  const [x, z] = MOON_DISPLAY.at;
  for (const at of [SPAWN, EXIT, TRIVIA_SPOT]) assert.ok(!blocked(at), `${at}`);
  assert.ok(clear(SPAWN, TRIVIA_SPOT));
  // the regular in the west aisle, the chat spot and the lounge chair
  assert.ok(clear(SPAWN, [-3.3, 3.2]));
  assert.ok(clear([-3.3, 3.2], [-3.3, 0.8]));
  assert.ok(clear(SPAWN, [-6.3, 3.0]));
  assert.ok(clear([-6.3, 3.0], [-6.5, 1.0]));
  // up the middle aisle to the browser, and in front of the clerk
  assert.ok(clear(SPAWN, [-0.8, -1.0]));
  assert.ok(clear([-0.8, -1.0], [-0.8, -3.5]));
  assert.ok(clear(SPAWN, [CLERK[0], 1.5]));
  // standing in front of the display, from the entrance side
  assert.ok(!blocked([x, z + 0.28 * MOON_DISPLAY.scale + 0.45]));
});
