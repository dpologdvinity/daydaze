// The Velvet Room's Meshy decor: the bar's front edge follows the curve, the
// stools sit at a bar-stool's distance from it, the moon crown is solid, and
// the walk from the street door to every stool, the bar game, the dance floor
// and the way back to the plaza stays open for the player's body.
import assert from "node:assert/strict";
import test from "node:test";
import { areaOf, BODY_RADIUS, isBlocked } from "./area.ts";
import { hotspotsIn } from "./hotspots.ts";
import { ROOMS } from "./rooms.ts";
import { seatsIn } from "./seats.ts";
import { pointInPolygon, type Vec2 } from "./walk.ts";
import {
  BANQUETTE_AT,
  BAR_MODEL,
  BAR_SCALE,
  BAR_X,
  barFrontZ,
  BLOCKERS,
  COUNTER_FRONT_Z,
  CROWN_AT,
  CROWN_CRESCENTS,
  CROWN_MODEL,
  CROWN_SCALE,
  CROWN_TIP_GAP,
  STOOL_XS,
  STOOL_Z,
} from "./velvetRoom.ts";

const room = ROOMS["velvet-room"];

test("the bar's front meets the counter line in the middle and falls away to its ends", () => {
  assert.ok(Math.abs((barFrontZ(BAR_X) ?? NaN) - COUNTER_FRONT_Z) < 1e-9);
  let last = COUNTER_FRONT_Z;
  for (let dx = 0.1; dx < 1.7; dx += 0.1) {
    const z = barFrontZ(BAR_X + dx);
    assert.ok(z !== null && z <= last + 1e-9, `front rises at dx ${dx}`);
    assert.equal(barFrontZ(BAR_X - dx), z, "the bar is symmetric");
    last = z ?? last;
  }
  // past the tip there is no bar
  assert.equal(barFrontZ(BAR_X + (BAR_MODEL.w / 2 + 0.1) * BAR_SCALE), null);
});

test("every stool sits 0.3 to 0.8 m from the bar's front, outside the floor", () => {
  assert.equal(seatsIn("velvet-room").length, STOOL_XS.length);
  for (const x of STOOL_XS) {
    const front = barFrontZ(x);
    assert.ok(front !== null, `stool ${x} is past the bar's end`);
    const gap = STOOL_Z - front;
    assert.ok(gap >= 0.3 && gap <= 0.8, `stool ${x} is ${gap} m off the bar`);
    assert.equal(pointInPolygon(room.walkable, [x, STOOL_Z]), false);
  }
});

test("the stool seats and the scene's stools use the same x", () => {
  const seats = seatsIn("velvet-room").map((s) => s.at[0]);
  assert.deepEqual(seats, [...STOOL_XS]);
});

test("each crescent of the crown is solid and the gap between their tips is shut", () => {
  const area = areaOf(room);
  assert.deepEqual(room.blockers, BLOCKERS);
  for (const [x0, x1] of [CROWN_CRESCENTS.left, CROWN_CRESCENTS.right]) {
    const mid = CROWN_AT[0] + ((x0 + x1) / 2) * CROWN_SCALE;
    assert.equal(isBlocked(area, [mid, CROWN_AT[1]]), true);
  }
  // the tips are closer than a body is wide, so nobody walks between them
  assert.ok(CROWN_TIP_GAP < 2 * BODY_RADIUS, `${CROWN_TIP_GAP} m is a gate`);
  assert.equal(isBlocked(area, CROWN_AT), true);
  // a body's width past the outer edge, and in front of the crown, is open
  const outer = CROWN_AT[0] + CROWN_CRESCENTS.right[1] * CROWN_SCALE;
  assert.equal(isBlocked(area, [outer + 0.4, CROWN_AT[1]]), false);
  assert.equal(isBlocked(area, [CROWN_AT[0], CROWN_AT[1] + 0.8]), false);
});

test("the crown stands inside the room under the ceiling", () => {
  assert.ok(CROWN_MODEL.h * CROWN_SCALE < 3.5);
  const half = (CROWN_MODEL.w * CROWN_SCALE) / 2;
  assert.ok(CROWN_AT[0] - half > -6 && CROWN_AT[0] + half < 6);
});

test("the banquette is clear of the walkable floor", () => {
  const [x, z] = BANQUETTE_AT;
  // its depth is along x once turned to face west
  for (const dz of [-1.6, 0, 1.6])
    assert.equal(
      pointInPolygon(room.walkable, [x, z + dz]),
      false,
      `walkable at z ${z + dz}`,
    );
});

/** Cells reachable from `start` on a 0.1 m grid over the floor minus blockers. */
function flood(start: Vec2): Set<string> {
  const area = areaOf(room);
  const G = 0.1;
  const key = (i: number, j: number) => `${i},${j}`;
  const free = (i: number, j: number) =>
    pointInPolygon(room.walkable, [i * G, j * G]) &&
    !isBlocked(area, [i * G, j * G]);
  const seen = new Set<string>();
  const first: [number, number] = [
    Math.round(start[0] / G),
    Math.round(start[1] / G),
  ];
  assert.ok(free(...first), `the flood starts on a blocked cell ${start}`);
  const queue: [number, number][] = [first];
  seen.add(key(...first));
  for (let q = 0; q < queue.length; q++) {
    const cell = queue[q];
    if (!cell) break;
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const n: [number, number] = [cell[0] + di, cell[1] + dj];
      if (seen.has(key(...n)) || !free(...n)) continue;
      seen.add(key(...n));
      queue.push(n);
    }
  }
  return seen;
}

test("the street door reaches the bar, the stools, the dance floor and the plaza door", () => {
  const door = room.portals.find((p) => p.id === "to-city");
  assert.ok(door);
  const open = flood(door.position);
  const reached = (p: Vec2) =>
    open.has(`${Math.round(p[0] / 0.1)},${Math.round(p[1] / 0.1)}`);
  assert.ok(reached(room.spawn.position), "spawn is cut off");
  assert.ok(reached([-2.4, 1.5]), "the dance floor is cut off");
  for (const s of seatsIn("velvet-room"))
    assert.ok(reached(s.approach), `${s.id} cannot be walked up to`);
  for (const spot of hotspotsIn("velvet-room"))
    assert.ok(reached(spot.position), `${spot.id} is cut off`);
  for (const p of room.portals)
    assert.ok(reached(p.position), `${p.id} is cut off`);
});

test("the walk past the crown's west end keeps a body's width", () => {
  // the corridor between the crown and the west wall is the street door's
  // shortest way onto the dance floor, so it must stay wider than the body
  const west = CROWN_AT[0] + CROWN_CRESCENTS.left[0] * CROWN_SCALE;
  const corridor = west - -5.3;
  assert.ok(corridor > 2 * BODY_RADIUS, `corridor is only ${corridor} m`);
});
