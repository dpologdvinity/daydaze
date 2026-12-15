// Which car body draws at a distance: near the camera a car is never the
// faceted distance twin, on any tier (issue #796).
import assert from "node:assert/strict";
import { test } from "node:test";
import { NEAR_BODY, carIsFar } from "./carDetail.ts";

test("a car at sidewalk range draws its full body on every tier", () => {
  for (const tier of ["low", "high"] as const)
    for (const meters of [0, 1.5, 5, 8])
      assert.equal(carIsFar(tier, meters), false, `${tier} at ${meters} m`);
});

test("beyond its tier's reach a car draws the distance twin", () => {
  for (const tier of ["low", "high"] as const) {
    assert.equal(carIsFar(tier, NEAR_BODY[tier]), false);
    assert.equal(carIsFar(tier, NEAR_BODY[tier] + 0.1), true);
  }
});

test("the low tier's reach is shorter than the high tier's but not nothing", () => {
  assert.ok(NEAR_BODY.low >= 8 && NEAR_BODY.low < NEAR_BODY.high);
});
