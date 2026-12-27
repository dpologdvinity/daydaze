// The Back Room's Meshy sunburst fireplace blocks the player at its real
// footprint, stands clear of the door, the booths and every seat approach, and
// the floor stays walkable from the entrance to the bar, booths and lounge.
import assert from "node:assert/strict";
import test from "node:test";
import { areaOf, BODY_RADIUS, isBlocked } from "../../world/area.ts";
import {
  ARMCHAIR,
  BAR,
  BOOTHS,
  BOUNDS,
  EXIT,
  FIREPLACE,
  SPAWN,
  STOOL_XS,
  STOOL_Z,
} from "./backRoom.ts";
import { CHAT_SPOTS } from "../../world/chatSpots.ts";
import { reachableFrom } from "../../world/reachFill.ts";
import { ROOMS } from "../../core/rooms.ts";
import { VENUE_FOLK } from "../../social/venueFolk.ts";
import type { Vec2 } from "../../world/walk.ts";

const area = areaOf(ROOMS["back-room"]);
const half = FIREPLACE.width / 2;

test("the fireplace stands against the south wall and blocks the player along its whole surround", () => {
  const z = BOUNDS.z1 - FIREPLACE.depth / 2;
  for (const x of [FIREPLACE.x - half + 0.05, FIREPLACE.x, FIREPLACE.x + half])
    assert.ok(isBlocked(area, [x, z]), `${x}`);
  // the blocker is the surround's full width, not narrower: a probe just past
  // each end is still within a body's radius of it, one a body and more past is not
  for (const side of [-1, 1]) {
    assert.ok(isBlocked(area, [FIREPLACE.x + side * (half + 0.2), z]));
    assert.ok(
      !isBlocked(area, [FIREPLACE.x + side * (half + BODY_RADIUS + 0.2), z]),
    );
  }
  // the hearth rug in front of it is open floor
  assert.ok(!isBlocked(area, [FIREPLACE.x, BOUNDS.z1 - FIREPLACE.depth - 0.6]));
  assert.ok(FIREPLACE.x - half >= BOUNDS.x0 && FIREPLACE.x + half <= BOUNDS.x1);
});

test("the fireplace keeps the entrance, the bookcase door and the booths clear", () => {
  // the exit pad (0, 5.6) and the bookcase door (x -4.7 to -2.5, south wall)
  assert.ok(FIREPLACE.x + half < -4.7 + 0.3);
  assert.ok(FIREPLACE.x + half < EXIT[0] - 1);
  for (const { table } of BOOTHS) assert.ok(table[1] < BOUNDS.z1 - 3);
});

test("no patron or chat huddle stands on the fireplace's hearth", () => {
  const near = ([x, z]: Vec2) =>
    Math.abs(x - FIREPLACE.x) < half + 0.4 &&
    z > BOUNDS.z1 - FIREPLACE.depth - 0.9;
  for (const folk of VENUE_FOLK["back-room"] ?? [])
    assert.ok(!near(folk.at), `${folk.at}`);
  for (const spot of CHAT_SPOTS["back-room"] ?? [])
    assert.ok(!near(spot.at), `${spot.at}`);
  assert.ok(!near(ARMCHAIR.at));
});

test("from the entrance a walker reaches the bar, the stools, the booths, the armchair and the hearth", () => {
  const canReach = reachableFrom(area, SPAWN);
  const targets: Vec2[] = [
    EXIT,
    [(BAR.x0 + BAR.x1) / 2, STOOL_Z + 0.6],
    ...STOOL_XS.map((x): Vec2 => [x, STOOL_Z + 0.6]),
    // the booth benches are reached from the aisle on the table's west side
    ...BOOTHS.map(({ table: [x, z] }): Vec2 => [x - 1.4, z]),
    [ARMCHAIR.at[0] + 0.9, ARMCHAIR.at[1]],
    [FIREPLACE.x, BOUNDS.z1 - FIREPLACE.depth - 0.6],
  ];
  for (const at of targets) assert.ok(canReach(at), `${at}`);
});
