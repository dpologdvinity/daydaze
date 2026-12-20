// Lechon and Kamayan Hall's Meshy decor: the proscenium's curtain posts and the
// cook-off trophy's plinth are solid for the player's body (the same
// radius-aware check the walker uses), the centerpiece sits on the boodle
// leaf, and the spawn still reaches the stoves, the carving station, the
// way through the proscenium and the exit at the player's real radius.
import assert from "node:assert/strict";
import { test } from "node:test";
import { simulateWalk } from "../../scripts/walk-sim.ts";
import { BODY_RADIUS, areaOf, isBlocked } from "./area.ts";
import {
  CENTERPIECE,
  COOKOFF_TROPHY,
  FLOOR_BOUNDS,
  PROSCENIUM,
  SERVER,
  STOVES,
  TABLE,
} from "./kamayanHall.ts";
import { ROOMS } from "./rooms.ts";
import type { Vec2 } from "./walk.ts";

const room = ROOMS["kamayan-hall"];
const area = areaOf(room);

test("the proscenium's curtain posts are solid and its opening is walkable", () => {
  const { x, z, reach, opening, half } = PROSCENIUM;
  for (const side of [-1, 1]) {
    const mid = z + (side * (opening + reach)) / 2;
    assert.equal(isBlocked(area, [x, mid]), true, "curtain post");
    // the body radius counts: a step off the post's face is still blocked
    assert.equal(isBlocked(area, [x + half + 0.05, mid]), true);
    assert.equal(isBlocked(area, [x + half + 0.6, mid]), false);
  }
  assert.equal(isBlocked(area, [x, z]), false, "the opening");
  assert.equal(isBlocked(area, [x, z + opening - 0.35]), false);
});

test("the proscenium stands inside the hall and clear of the table's head", () => {
  const { x, z, reach, half } = PROSCENIUM;
  assert.ok(x + half < FLOOR_BOUNDS.x1 && x - half > TABLE.x1);
  assert.ok(z - reach > FLOOR_BOUNDS.z0 && z + reach < FLOOR_BOUNDS.z1);
});

test("the cook-off trophy's plinth is solid and walkable around", () => {
  const { x, z, half } = COOKOFF_TROPHY;
  assert.equal(isBlocked(area, [x, z]), true);
  assert.equal(isBlocked(area, [x + half + 0.05, z]), true, "body radius");
  assert.equal(isBlocked(area, [x, z + half + 0.6]), false);
});

test("the centerpiece stands on the boodle leaf", () => {
  assert.ok(Math.abs(CENTERPIECE.x) < (TABLE.x1 - TABLE.x0) / 2);
  assert.ok(Math.abs(CENTERPIECE.z - TABLE.z) < TABLE.half - 0.25);
});

/** Walks each leg in turn from where the last one ended: the walker goes
 * straight (it does not path-find), so a player rounds the table in stages. */
function walkVia(legs: readonly Vec2[]) {
  let position: Vec2 = room.spawn.position;
  for (const at of legs) {
    const { arrived, summary } = simulateWalk(room, { position, yaw: 0 }, at);
    assert.ok(arrived, `${summary} heading for (${at.join(", ")})`);
    position = at;
  }
}

/** The lane between the table's head and the curtains, and the one east of them. */
const WEST_X = (TABLE.x1 + 0.1 + PROSCENIUM.x - PROSCENIUM.half) / 2;
const EAST_X = (FLOOR_BOUNDS.x1 + PROSCENIUM.x + PROSCENIUM.half) / 2 - 0.1;
/** Up the west lane to the kitchen's floor, north of the curtains. */
const KITCHEN_APPROACH: readonly Vec2[] = [
  [WEST_X, 0.6],
  [WEST_X, -3.9],
];

const ROUTES: readonly [string, readonly Vec2[]][] = [
  [
    "the first stove's cook spot",
    [...KITCHEN_APPROACH, [3.8, -3.9], STOVES[0].cook],
  ],
  ["the second stove's cook spot", [...KITCHEN_APPROACH, STOVES[1].cook]],
  // in the aisle between the station and the table, by the server
  ["the carving station", [[SERVER[0] + 0.15, SERVER[1] + 1.0]]],
  ["the proscenium's opening", [[PROSCENIUM.x, TABLE.z]]],
  ["the table's head, west of the curtains", [[PROSCENIUM.x - 0.8, TABLE.z]]],
  [
    "the lane east of the curtains",
    [
      [EAST_X, 0.8],
      [EAST_X, TABLE.z],
    ],
  ],
  [
    "the trophy's plinth",
    [...KITCHEN_APPROACH, [COOKOFF_TROPHY.x, COOKOFF_TROPHY.z + 1.0]],
  ],
];

for (const [name, legs] of ROUTES) {
  test(`the spawn reaches ${name} at the body radius`, () => walkVia(legs));
}

test("the lanes either side of the curtains are wider than a body", () => {
  const { x, half } = PROSCENIUM;
  const west = x - half - (TABLE.x1 + 0.1);
  const east = FLOOR_BOUNDS.x1 - (x + half);
  assert.ok(
    west > 2 * BODY_RADIUS && east > 2 * BODY_RADIUS,
    `${west} ${east}`,
  );
});

test("the spawn still reaches the street exit", () => {
  for (const portal of room.portals) {
    const { summary } = simulateWalk(room, room.spawn, portal.position);
    assert.ok(summary.startsWith(`entered ${portal.id}`), summary);
  }
});
