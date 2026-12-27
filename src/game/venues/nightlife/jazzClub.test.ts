// The Midnight Horn's Meshy brass sculpture hangs over the stage, clear of the
// band, and the club's floor stays walkable from the door to every seat.
import assert from "node:assert/strict";
import test from "node:test";
import { areaOf, isBlocked } from "../../world/area.ts";
import {
  BAND,
  BOUNDS,
  EXIT,
  SCULPTURE,
  SPAWN,
  STAGE,
  STOOL_X,
  STOOL_ZS,
  TABLES,
} from "./jazzClub.ts";
import { reachableFrom } from "../../world/reachFill.ts";
import { ROOMS } from "../../core/rooms.ts";
import type { Vec2 } from "../../world/walk.ts";

const area = areaOf(ROOMS["jazz-club"]);

test("the sculpture hangs on the back wall over the stage, clear of the floor and the neon sign", () => {
  const half = SCULPTURE.width / 2;
  assert.ok(SCULPTURE.x - half >= STAGE.x0 && SCULPTURE.x + half <= STAGE.x1);
  // its footprint lies on the stage, whose blocker keeps the player from it
  for (const x of [SCULPTURE.x - half, SCULPTURE.x + half])
    assert.ok(isBlocked(area, [x, BOUNDS.z0 + SCULPTURE.depth / 2]));
  // above the stage deck and the band, below the neon sign (center 2.5 m)
  assert.ok(SCULPTURE.bottom > STAGE.height);
  assert.ok(SCULPTURE.bottom + SCULPTURE.height <= 2.3);
});

test("no band member stands inside the sculpture's projection", () => {
  for (const { at, part } of BAND) {
    const inX = Math.abs(at[0] - SCULPTURE.x) < SCULPTURE.width / 2;
    // the front of the sculpture is at z0 + depth; players keep 0.3 m clear
    assert.ok(!inX || at[1] > BOUNDS.z0 + SCULPTURE.depth + 0.3, part);
  }
});

test("from the door a walker reaches the exit, the stools, every table and the stage front", () => {
  const canReach = reachableFrom(area, SPAWN);
  const targets: Vec2[] = [
    EXIT,
    [0, STAGE.z1 + 0.5],
    ...STOOL_ZS.map((z): Vec2 => [STOOL_X - 0.9, z]),
    ...TABLES.map(([x, z]): Vec2 => [x, z + 0.95]),
  ];
  for (const at of targets) assert.ok(canReach(at), `${at}`);
});
