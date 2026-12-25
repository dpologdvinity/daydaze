// Oriented contacts, mass-weighted momentum, and collision damage.
import assert from "node:assert/strict";
import test from "node:test";
import {
  boxDistance,
  damageStage,
  impactDamage,
  overlapDepth,
  resolveCrash,
  sweepBoxHits,
} from "./crash.ts";

function car(x: number, z: number, vx = 0, mass = 1000, yaw = 0) {
  return { x, z, vx, vz: 0, mass, yaw, halfWidth: 1, halfLength: 2 };
}

test("overlap depth respects orientation and reports the contact normal", () => {
  const a = car(0, 0);
  const b = car(3, 0);
  const normal = { x: 0, z: 0 };
  assert.equal(overlapDepth(a, b, normal), 0);
  b.yaw = Math.PI / 2;
  b.x = 2.5;
  assert.ok(Math.abs(overlapDepth(a, b, normal) - 0.5) < 1e-9);
  assert.ok(Math.abs(normal.x - 1) < 1e-9);
  assert.ok(Math.abs(normal.z) < 1e-9);
  assert.equal(b.x, 2.5);
});

test("parallel cars in adjacent lanes do not collide", () => {
  assert.equal(resolveCrash(car(0, 0), car(2.1, 0)), 0);
});

test("a side impact conserves momentum and pushes a bus less than a compact", () => {
  const a = car(0, 0, 12);
  const b = car(1.9, 0, 0, 9000);
  const energy = resolveCrash(a, b);
  assert.ok(energy > 0);
  assert.ok(Math.abs(a.vx * a.mass + b.vx * b.mass - 12000) < 1e-8);
  assert.ok(b.vx > 0 && b.vx < 2);
  assert.equal(resolveCrash(a, b), 0);
});

test("a rotated car rear-ends along the long axis", () => {
  const a = car(0, 0, 10, 1000, Math.PI / 2);
  const b = car(3.9, 0, 0, 1000, Math.PI / 2);
  assert.ok(resolveCrash(a, b) > 0);
  assert.ok(b.vx > a.vx);
});

test("damage is cumulative, capped, and advances through the visual stages", () => {
  assert.equal(damageStage(0), 0);
  assert.equal(damageStage(impactDamage(0, 6000)), 1);
  assert.equal(damageStage(impactDamage(0.1, 24000)), 2);
  assert.equal(damageStage(impactDamage(0.5, 30000)), 3);
  assert.equal(impactDamage(0.9, 100000), 1);
});

test("boxDistance returns exact gap and outward normal from a toward b", () => {
  const normal = { x: 0, z: 0 };
  assert.ok(Math.abs(boxDistance(car(0, 0), car(2.5, 0), normal) - 0.5) < 1e-9);
  assert.ok(Math.abs(normal.x - 1) < 1e-9);
  assert.ok(Math.abs(normal.z) < 1e-9);
  assert.equal(boxDistance(car(0, 0), car(1.5, 0)), 0);
});

test("sweepBoxHits detects rotational corner clips and allows parallel near misses", () => {
  const normal = { x: 0, z: 0 };
  // Car rotating 180 deg sweeps a corner through an adjacent box even though
  // start (yaw=0) and end (yaw=PI) are both parallel and disjoint.
  const rotating = car(0, 0, 0, 1000, 0);
  const sideCar = car(2.1, 0, 0, 1000, 0);
  assert.equal(sweepBoxHits(rotating, 0, 0, Math.PI, sideCar, normal), true);
  assert.ok(Math.hypot(normal.x, normal.z) > 0.99);

  // Parallel slide passing 1 cm clear stays disjoint.
  assert.equal(sweepBoxHits(car(0, -10), 0, 20, 0, car(2.01, 0)), false);

  // Shallow fast diagonal clip with both endpoints clear hits.
  assert.equal(sweepBoxHits(car(-5, 0), 10, 0, 0, car(0, 2.9)), true);
});
