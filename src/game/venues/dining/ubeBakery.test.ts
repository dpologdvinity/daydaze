// Purple Pandesal Bakery's Meshy window display: solid for the player's body
// (the same radius-aware check the walker uses), inside its window bay and the
// shell, the same footprint in the standalone room and the city shell, and the
// way from the spawn to every seat, the counter and the street exit stays open.
import assert from "node:assert/strict";
import { test } from "node:test";
import { simulateWalk } from "../../../../scripts/walk-sim.ts";
import { areaOf, isBlocked } from "../../world/area.ts";
import { WALK_IN_SHELLS } from "../../city/walkInShells.ts";
import { ROOMS } from "../../core/rooms.ts";
import { seatsIn } from "../../world/seats.ts";
import {
  BLOCKERS,
  DISPLAY_HEIGHT,
  DISPLAY_TREADS,
  WINDOW_DISPLAY,
} from "./ubeBakery.ts";

const room = ROOMS["ube-bakery"];
const area = areaOf(room);
const shell = WALK_IN_SHELLS["ube-bakery"];
const { x, z, halfX, halfZ } = WINDOW_DISPLAY;

test("the display is solid at the body radius and walkable around", () => {
  assert.equal(isBlocked(area, [x, z]), true);
  assert.equal(isBlocked(area, [x + halfX + 0.05, z]), true, "body radius");
  assert.equal(isBlocked(area, [x, z - halfZ - 0.05]), true, "body radius");
  assert.equal(isBlocked(area, [x, z - halfZ - 0.6]), false);
  assert.equal(isBlocked(area, [x + halfX + 0.6, z]), false);
});

test("the display stands in the front-left window bay, inside the glass", () => {
  assert.ok(shell);
  const bay = shell.windows.find((w) => w.x0 < x && x < w.x1);
  assert.ok(bay, "a window bay over it");
  assert.ok(x - halfX >= bay.x0 && x + halfX <= bay.x1, "inside the bay");
  // the front wall's inner face is where the glass starts
  const glass = shell.bounds.z1 - shell.front;
  assert.ok(
    z + halfZ <= glass && glass - (z + halfZ) < 0.2,
    "against the glass",
  );
  // under the glass's top, so the street sees all of it
  assert.ok(DISPLAY_HEIGHT < bay.top && DISPLAY_HEIGHT > bay.sill);
});

test("the city shell keeps the display's solid, and the room the same one", () => {
  assert.ok(shell);
  assert.deepEqual(shell.blockers, BLOCKERS);
  assert.deepEqual(room.blockers, BLOCKERS);
});

test("each tread is inside the display's footprint, front to back", () => {
  let before = Infinity;
  for (const t of DISPLAY_TREADS) {
    assert.ok(Math.abs(t.z) < halfZ && t.y < DISPLAY_HEIGHT);
    assert.ok(t.z < before, "each tread is further back than the last");
    before = t.z;
  }
});

test("the spawn reaches every seat's approach at the body radius", () => {
  for (const seat of seatsIn("ube-bakery")) {
    const { arrived, summary } = simulateWalk(room, room.spawn, seat.approach);
    assert.ok(arrived, `${seat.id}: ${summary}`);
  }
});

test("the spawn reaches the counter's front", () => {
  const { arrived, summary } = simulateWalk(room, room.spawn, [0.55, -0.3]);
  assert.ok(arrived, summary);
});

test("the spawn still reaches the street exit", () => {
  for (const portal of room.portals) {
    const { summary } = simulateWalk(room, room.spawn, portal.position);
    assert.ok(summary.startsWith(`entered ${portal.id}`), summary);
  }
});
