// Tests for the perceptual distance-detail (LOD) policy in src/game/city/lod.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { NEAR_BODY } from "./traffic/carDetail.ts";
import {
  CHAT_DOLLS,
  CROWD_RADIUS,
  PEDESTRIAN_DOLLS,
  TREE_LOW_FAR,
} from "./tuning.ts";
import {
  CAR_NEAR_RANGE,
  CHAT_DOLL_COUNT,
  CHAT_DOLL_RADIUS,
  CROWD_DRAW_RADIUS,
  DOLL_LOD,
  FURNITURE_LOD_SCALE,
  LOD_MODES,
  MESHY_NEAR_FULL,
  PARKED_RANGE_SCALE,
  PED_DOLL_COUNT,
  PED_DOLL_RADIUS,
  TRAFFIC_DRAW_RANGE,
  TREE_LOW_RANGE,
  TREE_NEAR_RANGE,
  carFarAt,
  dollLodRange,
  isLodMode,
} from "./lod.ts";

test("isLodMode accepts only the three named modes", () => {
  for (const mode of LOD_MODES) assert.equal(isLodMode(mode), true);
  for (const bad of ["auto", "ultra", "", null, undefined, 1])
    assert.equal(isLodMode(bad), false);
});

test("visuals >= balanced >= performance across all tiers and ranges", () => {
  for (const tier of ["low", "high"] as const) {
    assert.ok(
      CAR_NEAR_RANGE.performance[tier] <= CAR_NEAR_RANGE.balanced[tier] &&
        CAR_NEAR_RANGE.balanced[tier] <= CAR_NEAR_RANGE.visuals[tier],
    );
    assert.ok(
      TRAFFIC_DRAW_RANGE.performance[tier] <=
        TRAFFIC_DRAW_RANGE.balanced[tier] &&
        TRAFFIC_DRAW_RANGE.balanced[tier] <= TRAFFIC_DRAW_RANGE.visuals[tier],
    );
    assert.ok(
      PARKED_RANGE_SCALE.performance[tier] <=
        PARKED_RANGE_SCALE.balanced[tier] &&
        PARKED_RANGE_SCALE.balanced[tier] <= PARKED_RANGE_SCALE.visuals[tier],
    );
    assert.ok(
      PED_DOLL_COUNT.performance[tier] <= PED_DOLL_COUNT.balanced[tier] &&
        PED_DOLL_COUNT.balanced[tier] <= PED_DOLL_COUNT.visuals[tier],
    );
    assert.ok(
      PED_DOLL_RADIUS.performance[tier] <= PED_DOLL_RADIUS.balanced[tier] &&
        PED_DOLL_RADIUS.balanced[tier] <= PED_DOLL_RADIUS.visuals[tier],
    );
    assert.ok(
      CHAT_DOLL_COUNT.performance[tier] <= CHAT_DOLL_COUNT.balanced[tier] &&
        CHAT_DOLL_COUNT.balanced[tier] <= CHAT_DOLL_COUNT.visuals[tier],
    );
    assert.ok(
      CHAT_DOLL_RADIUS.performance[tier] <= CHAT_DOLL_RADIUS.balanced[tier] &&
        CHAT_DOLL_RADIUS.balanced[tier] <= CHAT_DOLL_RADIUS.visuals[tier],
    );
    assert.ok(
      CROWD_DRAW_RADIUS.performance[tier] <= CROWD_DRAW_RADIUS.balanced[tier] &&
        CROWD_DRAW_RADIUS.balanced[tier] <= CROWD_DRAW_RADIUS.visuals[tier],
    );
    assert.ok(
      MESHY_NEAR_FULL.performance[tier] <= MESHY_NEAR_FULL.balanced[tier] &&
        MESHY_NEAR_FULL.balanced[tier] <= MESHY_NEAR_FULL.visuals[tier],
    );
  }
  assert.ok(
    FURNITURE_LOD_SCALE.performance <= FURNITURE_LOD_SCALE.balanced &&
      FURNITURE_LOD_SCALE.balanced <= FURNITURE_LOD_SCALE.visuals,
  );
  assert.ok(
    TREE_NEAR_RANGE.performance <= TREE_NEAR_RANGE.balanced &&
      TREE_NEAR_RANGE.balanced <= TREE_NEAR_RANGE.visuals,
  );
  assert.ok(
    TREE_LOW_RANGE.performance <= TREE_LOW_RANGE.balanced &&
      TREE_LOW_RANGE.balanced <= TREE_LOW_RANGE.visuals,
  );
});

test("carFarAt switches strictly past the tier and mode cutoff", () => {
  for (const mode of LOD_MODES) {
    for (const tier of ["low", "high"] as const) {
      const limit = CAR_NEAR_RANGE[lodModeKey(mode)][tier];
      assert.equal(carFarAt(tier, mode, limit), false);
      assert.equal(carFarAt(tier, mode, limit + 0.1), true);
    }
  }
  // On low tier, visible traffic keeps chase-camera headroom before hitting -lo.
  assert.ok(
    CAR_NEAR_RANGE.performance.low >= TRAFFIC_DRAW_RANGE.performance.low + 16,
  );
  assert.ok(
    CAR_NEAR_RANGE.balanced.low >= TRAFFIC_DRAW_RANGE.balanced.low + 16,
  );
  assert.ok(CAR_NEAR_RANGE.visuals.high >= TRAFFIC_DRAW_RANGE.visuals.high);
});

test("legacy tuning and carDetail exports stay derived from lod.ts", () => {
  assert.deepEqual(NEAR_BODY, CAR_NEAR_RANGE.balanced);
  assert.equal(TREE_LOW_FAR, TREE_LOW_RANGE.balanced);
  assert.deepEqual(PEDESTRIAN_DOLLS, PED_DOLL_COUNT.performance);
  assert.deepEqual(CHAT_DOLLS, CHAT_DOLL_COUNT.performance);
  assert.deepEqual(CROWD_RADIUS, CROWD_DRAW_RADIUS.balanced);
});

function lodModeKey(mode: (typeof LOD_MODES)[number]) {
  return mode;
}

test("dollLodRange preserves hysteresis and keeps the player's own doll near", () => {
  for (const mode of LOD_MODES) {
    const high = DOLL_LOD[mode].high;
    const lowNpc = DOLL_LOD[mode].lowNpc;
    assert.ok(high[0] < high[1], `${mode} high hysteresis`);
    assert.ok(lowNpc[0] <= lowNpc[1], `${mode} lowNpc hysteresis`);
    assert.deepEqual(dollLodRange("low", mode, true), high);
    assert.deepEqual(dollLodRange("low", mode, false), lowNpc);
    assert.deepEqual(dollLodRange("high", mode, false), high);
  }
  assert.ok(DOLL_LOD.balanced.high[1] > DOLL_LOD.performance.high[1]);
  assert.ok(DOLL_LOD.visuals.high[1] > DOLL_LOD.balanced.high[1]);
  assert.ok(DOLL_LOD.visuals.lowNpc[1] > 0);
});
