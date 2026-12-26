// Police dispatch must find a clear approach as well as an unoccupied spawn.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isBlocked } from "../area.ts";
import { CITY_SOLIDS } from "../city/citySolids.ts";
import { CITY_AREA, CITY_SPAWN } from "../city/layout.ts";
import {
  circleVsSolidMtv,
  queryNearbySolids,
  type SolidVolume,
} from "../solids.ts";
import type { Vec2 } from "../walk.ts";
import { findPursuitSpawn } from "./pursuitSpawn.ts";

const nearby: SolidVolume[] = [];
const mtv = { x: 0, z: 0, depth: 0 };
function clear(at: Vec2): boolean {
  queryNearbySolids(CITY_SOLIDS, [], at[0], at[1], 0.35, nearby);
  return (
    !isBlocked(CITY_AREA, at) &&
    !nearby.some(
      (solid) =>
        solid.topY > 0.03 &&
        solid.baseY < 1.8 &&
        circleVsSolidMtv(at[0], at[1], 0.35, solid, mtv),
    )
  );
}

test("a downtown foot patrol is dispatched away from the trashcan blocking its approach", () => {
  const target = CITY_SPAWN.position;
  const at = findPursuitSpawn(CITY_AREA, target, CITY_SPAWN.yaw, clear);
  assert.ok(at);
  assert.notDeepEqual(at, [8, -5]);
  const distance = Math.hypot(target[0] - at[0], target[1] - at[1]);
  for (let t = 0; t <= distance - 2.4; t += 0.05) {
    assert.ok(
      clear([
        at[0] + ((target[0] - at[0]) * t) / distance,
        at[1] + ((target[1] - at[1]) * t) / distance,
      ]),
    );
  }
});

test("a cruiser retains its original dispatch, and a blocked foot patrol waits", () => {
  assert.deepEqual(
    findPursuitSpawn(CITY_AREA, CITY_SPAWN.position, CITY_SPAWN.yaw),
    [8, -5],
  );
  assert.equal(
    findPursuitSpawn(
      CITY_AREA,
      CITY_SPAWN.position,
      CITY_SPAWN.yaw,
      () => false,
    ),
    null,
  );
});
