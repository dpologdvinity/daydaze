// Tests for car OBB orientation normalization, tiered vehicle solids,
// zero-allocation buffer reuse, and parked car solid generation.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CLIMB_MAX_HEIGHT,
  circleVsSolidMtv,
  type SolidVolume,
} from "../../core/solids.ts";
import { BODY_LENGTH } from "../../driving/bodies.ts";
import { ROAD_HEIGHT } from "../buildings/ground.ts";
import { PARKED_CARS } from "../street/dressing.ts";
import { CAR_HEIGHTS } from "../solidDimensions.ts";
import { PARKED_CAR_SOLIDS, carObb, carTierSolids } from "./carSolids.ts";

test("carObb stretches half-length along X when carYaw = 0", () => {
  const shape = carObb(0, 0, 0, "sedan");
  assert.equal(shape.kind, "obb");
  assert.equal(shape.hz, BODY_LENGTH.sedan / 2);
  assert.equal(shape.hz, 2.25);
  assert.ok(shape.hx < shape.hz);

  const vol: SolidVolume = {
    id: "sedan-0",
    shape,
    baseY: ROAD_HEIGHT,
    topY: ROAD_HEIGHT + CAR_HEIGHTS.sedan.roofY,
    role: "solid",
    climbable: false,
  };
  const mtv = { x: 0, z: 0, depth: 0 };
  // Along X (front/back bumper) hits well past 1.5 m; along Z (door) misses at 1.5 m.
  assert.equal(circleVsSolidMtv(2.3, 0, 0.35, vol, mtv), true);
  assert.equal(circleVsSolidMtv(0, 1.5, 0.35, vol, mtv), false);
});

test("carObb stretches half-length along Z when carYaw = PI/2", () => {
  const shape = carObb(0, 0, Math.PI / 2, "sedan");
  assert.equal(shape.kind, "obb");

  const vol: SolidVolume = {
    id: "sedan-90",
    shape,
    baseY: ROAD_HEIGHT,
    topY: ROAD_HEIGHT + CAR_HEIGHTS.sedan.roofY,
    role: "solid",
    climbable: false,
  };
  const mtv = { x: 0, z: 0, depth: 0 };
  assert.equal(circleVsSolidMtv(0, 2.3, 0.35, vol, mtv), true);
  assert.equal(circleVsSolidMtv(1.5, 0, 0.35, vol, mtv), false);
});

test("carObb diagonal yaw matches traffic forward vector (cos(yaw), -sin(yaw))", () => {
  const yaw = Math.PI / 4;
  const shape = carObb(0, 0, yaw, "sedan");
  assert.equal(shape.kind, "obb");
  // Local +z in solid OBB maps to (sin(obbYaw), cos(obbYaw)).
  const fx = Math.sin(shape.yaw);
  const fz = Math.cos(shape.yaw);
  assert.ok(Math.abs(fx - Math.cos(yaw)) < 1e-9);
  assert.ok(Math.abs(fz - -Math.sin(yaw)) < 1e-9);
});

test("carTierSolids emits 3 climbable tiers for a sedan at ROAD_HEIGHT", () => {
  const out: SolidVolume[] = [];
  const count = carTierSolids("test-sedan", 0, 0, 0, "sedan", ROAD_HEIGHT, out);
  assert.equal(count, 3);
  assert.equal(out.length, 3);

  const [hood, cabin, trunk] = out;
  assert.equal(hood.baseY, ROAD_HEIGHT);
  assert.equal(cabin.baseY, ROAD_HEIGHT);
  assert.equal(trunk.baseY, ROAD_HEIGHT);
  assert.ok(hood.topY < cabin.topY, "hood should be lower than cabin roof");
  assert.ok(trunk.topY < cabin.topY, "trunk should be lower than cabin roof");

  // Ground -> hood, hood -> cabin, ground -> trunk, trunk -> cabin each <= 1.50 m.
  assert.ok(hood.topY - ROAD_HEIGHT <= CLIMB_MAX_HEIGHT);
  assert.ok(cabin.topY - hood.topY <= CLIMB_MAX_HEIGHT);
  assert.ok(trunk.topY - ROAD_HEIGHT <= CLIMB_MAX_HEIGHT);
  assert.ok(cabin.topY - trunk.topY <= CLIMB_MAX_HEIGHT);

  assert.equal(hood.shape.kind, "obb");
  assert.equal(cabin.shape.kind, "obb");
  assert.equal(trunk.shape.kind, "obb");
  if (
    hood.shape.kind === "obb" &&
    cabin.shape.kind === "obb" &&
    trunk.shape.kind === "obb"
  ) {
    // At carYaw = 0 (facing +x), hood is ahead (+x) and trunk behind (-x).
    assert.ok(hood.shape.cx > cabin.shape.cx);
    assert.ok(cabin.shape.cx > trunk.shape.cx);
  }
});

test("carTierSolids emits 1 non-climbable box for ambulance, schoolbus, and jeepney", () => {
  for (const body of ["ambulance", "schoolbus", "jeepney"] as const) {
    const out: SolidVolume[] = [];
    const count = carTierSolids(body, 0, 0, 0, body, ROAD_HEIGHT, out);
    assert.equal(count, 1, body);
    assert.equal(out.length, 1, body);
    assert.equal(out[0].baseY, ROAD_HEIGHT, body);
    assert.equal(out[0].climbable, false, body);
  }
});

test("carTierSolids emits 2 tiers for sports (zero trunk length)", () => {
  const out: SolidVolume[] = [];
  const count = carTierSolids("sports", 0, 0, 0, "sports", ROAD_HEIGHT, out);
  assert.equal(count, 2);
});

test("carTierSolids reuses buffer slots when out is reset", () => {
  const out: SolidVolume[] = [];
  carTierSolids("s1", 0, 0, 0, "sedan", ROAD_HEIGHT, out);
  const firstRef = out[0];
  out.length = 0;
  carTierSolids("s2", 10, 5, Math.PI / 2, "sedan", ROAD_HEIGHT, out);
  assert.equal(out[0], firstRef);
  assert.equal(out[0].id, "s2-hood");
});

test("PARKED_CAR_SOLIDS covers parked cars at ROAD_HEIGHT", () => {
  assert.ok(PARKED_CAR_SOLIDS.length >= PARKED_CARS.length);
  for (const solid of PARKED_CAR_SOLIDS) {
    assert.equal(solid.baseY, ROAD_HEIGHT);
  }
});
