// The Velvet Room's Meshy decor: the bar's front edge follows the curve, the
// stools sit at a bar-stool's distance from it, the moon crown hangs clear over
// the open dance floor, and
// the walk from the street door to every stool, the bar game, the dance floor
// and the way back to the plaza stays open for the player's body.
import assert from "node:assert/strict";
import test from "node:test";
import { areaOf, isBlocked } from "../../world/area.ts";
import { hotspotsIn } from "../../world/hotspots.ts";
import { NPC_LOOKS } from "../../avatar/look.ts";
import { ROOMS } from "../../core/rooms.ts";
import { seatsIn } from "../../world/seats.ts";
import { pointInPolygon, type Vec2 } from "../../world/walk.ts";
import {
  BANQUETTE_AT,
  BANQUETTE_SEAT_Y,
  BAR_MODEL,
  BAR_SCALE,
  BAR_X,
  barFrontZ,
  COUNTER_FRONT_Z,
  CROWN_AT,
  CROWN_CLEARANCE,
  CROWN_MODEL,
  CROWN_SCALE,
  CROWN_Y,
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

test("the crown hangs over the open dance floor, clear of every head", () => {
  // nothing in the room blocks the floor: the crown has no footprint
  assert.equal(room.blockers, undefined);
  const area = areaOf(room);
  assert.equal(isBlocked(area, [CROWN_AT[0], CROWN_AT[1]]), false);
  assert.ok(CROWN_CLEARANCE >= 2.5, `underside ${CROWN_CLEARANCE} m is low`);
  // its top stays under the 3.5 m ceiling, with room for the cables
  const top = CROWN_Y + (CROWN_MODEL.d * CROWN_SCALE) / 2;
  assert.ok(top < 3.5 - 0.1, `top ${top} m meets the ceiling`);
});

test("the crown's footprint stays inside the room, over the dance floor", () => {
  const halfW = (CROWN_MODEL.w * CROWN_SCALE) / 2;
  const halfD = (CROWN_MODEL.h * CROWN_SCALE) / 2;
  for (const [dx, dz] of [
    [-halfW, -halfD],
    [halfW, -halfD],
    [halfW, halfD],
    [-halfW, halfD],
  ] as const)
    assert.ok(
      pointInPolygon(room.walkable, [CROWN_AT[0] + dx, CROWN_AT[1] + dz]),
      "a corner of the crown is off the floor",
    );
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

test("the regular who sits at the banquette sits on its cushion", () => {
  const sitters = NPC_LOOKS.filter((n) => n.mood === "sit");
  assert.equal(sitters.length, 1);
  const [x, y, z] = sitters[0]?.at ?? [NaN, NaN, NaN];
  // the sit pose puts her hips 0.48 m above her origin
  assert.ok(Math.abs(y + 0.48 - BANQUETTE_SEAT_Y) < 0.03, `y ${y} floats`);
  // over the cushions: from the backrest's front edge out to the seat's edge
  assert.ok(x >= BANQUETTE_AT[0] - 0.5 && x <= BANQUETTE_AT[0] + 0.6, `x ${x}`);
  assert.ok(Math.abs(z - BANQUETTE_AT[1]) <= 1.2, `z ${z}`);
});
