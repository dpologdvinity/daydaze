// Physical routes, shell placement and camera clearance at the pilot storefront.
import assert from "node:assert/strict";
import { test } from "node:test";
import { clampToArea, isBlocked, stepInArea } from "../area.ts";
import { portalAt } from "../portals.ts";
import type { Vec2 } from "../walk.ts";
import { CITY_AREA } from "./layout.ts";
import { onRoad } from "./drive.ts";
import { WALK_INS, cityPoint, localPoint, cameraClearance } from "./walkIn.ts";

const pilot = WALK_INS[0];
test("the local entrance and its facing meet the world facade at street level", () => {
  assert.deepEqual(cityPoint(pilot, pilot.entrance), [330, 45]);
  const world = cityPoint(pilot, [2.5, 3]);
  assert.deepEqual(
    localPoint(pilot, world).map((n) => Number(n.toFixed(8))),
    [2.5, 3],
  );
  assert.deepEqual(cityPoint(pilot, [-2, 6.4]), [329, 45]);
});

test("a pedestrian crosses the threshold in both directions while cars stay outside", () => {
  let pos: Vec2 = [327, 45];
  for (const goal of [
    [334, 45],
    [327, 45],
  ] satisfies Vec2[]) {
    for (let i = 0; i < 100; i++) {
      pos = stepInArea(CITY_AREA, pos, goal, 0.15);
      assert.deepEqual(clampToArea(CITY_AREA, pos), pos);
      assert.equal(isBlocked(CITY_AREA, pos), false);
      assert.equal(portalAt(CITY_AREA, pos), null);
    }
    assert.deepEqual(pos, goal);
  }
  assert.equal(onRoad([330, 45], 0.9), false);
  assert.equal(onRoad([334, 45], 0.9), false);
});
test("large steps cannot cross the glazing or rear wall", () => {
  assert.ok(stepInArea(CITY_AREA, [328, 48], [334, 48], 12)[0] < 330);
  assert.ok(stepInArea(CITY_AREA, [334, 45], [341, 45], 12)[0] < 337);
});
test("camera rays pass through the entry and stop before glass or ceiling", () => {
  assert.equal(cameraClearance(332, 1.5, 45, 326, 1.5, 45), 1);
  assert.ok(cameraClearance(332, 1.5, 48, 326, 1.5, 48) < 0.35);
  assert.ok(cameraClearance(332, 1.5, 45, 332, 9, 45) < 0.45);
});
