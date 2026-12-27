// Lagoon Links' Meshy decor: the black-pearl shell is solid for the player's
// body (the same radius-aware check the walker uses) and stands clear of every
// green, and the spawn still reaches the tees, the starter, the bench and the
// gate at the body's real radius with it there.
import assert from "node:assert/strict";
import { test } from "node:test";
import { simulateWalk } from "../../../../scripts/walk-sim.ts";
import { areaOf, BODY_RADIUS, isBlocked } from "../../world/area.ts";
import {
  BLOCKERS,
  FLOOR_BOUNDS,
  HOLE_XS,
  HUT,
  PEARL_SHELL,
  SCORE_CUP,
  SCORE_POST,
  TEE_Z,
} from "./lagoonLinks.ts";
import { ROOMS } from "../../core/rooms.ts";
import type { Vec2 } from "../../world/walk.ts";

const room = ROOMS["mini-golf"];
const area = areaOf(room);

test("the pearl shell is solid at its widest reach, and walkable around", () => {
  const { x, z, halfX, halfZ } = PEARL_SHELL;
  assert.equal(isBlocked(area, [x, z]), true);
  // the body radius counts: a step off the shell's face is still blocked
  assert.equal(isBlocked(area, [x + halfX + 0.05, z]), true);
  assert.equal(isBlocked(area, [x, z + halfZ + 0.05]), true);
  assert.equal(isBlocked(area, [x + halfX + BODY_RADIUS + 0.1, z]), false);
  assert.equal(isBlocked(area, [x, z + halfZ + BODY_RADIUS + 0.1]), false);
});

test("the pearl shell stands inside the floor and clear of every green and the hut", () => {
  const { x, z, halfX, halfZ } = PEARL_SHELL;
  assert.ok(x - halfX > FLOOR_BOUNDS.x0 && x + halfX < FLOOR_BOUNDS.x1);
  assert.ok(z - halfZ > FLOOR_BOUNDS.z0 && z + halfZ < FLOOR_BOUNDS.z1);
  // BLOCKERS lists the greens' curbs first, then the bench, hut, windmill,
  // scorecard post and this shell: a body fits between the shell and each green
  const greens = BLOCKERS.slice(0, -5);
  assert.ok(greens.length >= 3);
  for (const green of greens) {
    const xs = green.map(([gx]) => gx);
    const zs = green.map(([, gz]) => gz);
    const apart =
      x - halfX >= Math.max(...xs) + 2 * BODY_RADIUS ||
      x + halfX <= Math.min(...xs) - 2 * BODY_RADIUS ||
      z - halfZ >= Math.max(...zs) + 2 * BODY_RADIUS ||
      z + halfZ <= Math.min(...zs) - 2 * BODY_RADIUS;
    assert.ok(apart, "a body fits between the shell and a green");
  }
  assert.ok(z + halfZ <= HUT.z0 || x + halfX <= HUT.x0 - 2 * BODY_RADIUS);
});

test("the shell cup stands on the scorecard post's card", () => {
  const cx = (SCORE_POST.x0 + SCORE_POST.x1) / 2;
  assert.ok(Math.abs(SCORE_CUP.x - cx) < 0.01);
  assert.ok(SCORE_CUP.z > SCORE_POST.z0 && SCORE_CUP.z < SCORE_POST.z1);
  // it stands over the post's solid footprint, so it needs no blocker of its own
  assert.equal(isBlocked(area, [SCORE_CUP.x, SCORE_CUP.z]), true);
});

/** Walks each leg in turn from where the last one ended. */
function walkVia(legs: readonly Vec2[]) {
  let position: Vec2 = room.spawn.position;
  for (const at of legs) {
    const { arrived, summary } = simulateWalk(room, { position, yaw: 0 }, at);
    assert.ok(arrived, `${summary} heading for (${at.join(", ")})`);
    position = at;
  }
}

const ROUTES: readonly [string, readonly Vec2[]][] = [
  ...HOLE_XS.map((x, i): [string, readonly Vec2[]] => [
    `the front of hole ${i + 1}'s tee`,
    [[x, TEE_Z + 1.1]],
  ]),
  // in front of the starter at the hut's course side
  ["the starter", [[(HUT.x0 + HUT.x1) / 2, HUT.z0 - 0.9]]],
  // the concourse, past the shell and the scorecard, to the scorecard's face
  [
    "the scorecard",
    [
      [PEARL_SHELL.x, 8.2],
      [(SCORE_POST.x0 + SCORE_POST.x1) / 2, 8.2],
    ],
  ],
  // round the shell's far side, between it and the second green
  ["the shell's north side", [[PEARL_SHELL.x, PEARL_SHELL.z - 1.1]]],
];

for (const [name, legs] of ROUTES) {
  test(`the spawn reaches ${name} at the body radius`, () => walkVia(legs));
}

test("the spawn still reaches the gate", () => {
  for (const portal of room.portals) {
    const { summary } = simulateWalk(room, room.spawn, portal.position);
    assert.ok(summary.startsWith(`entered ${portal.id}`), summary);
  }
});
