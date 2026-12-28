// Tests for mapping Clay Day's wheel seat from room-local to world space.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import {
  WALK_INS,
  cityPoint,
} from "../../../../game/city/buildings/walkIns.ts";
import { WHEEL_SEAT_LOCAL, WHEEL_SEAT_YAW, wheelSeatWorld } from "./seat.ts";

function angleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

test("standalone pottery leaves the wheel seat at room-local coordinates", () => {
  const identity = new THREE.Matrix4();
  const seat = wheelSeatWorld(identity);
  assert.ok(Math.abs(seat.position.x - WHEEL_SEAT_LOCAL[0]) < 1e-6);
  assert.ok(Math.abs(seat.position.y - WHEEL_SEAT_LOCAL[1]) < 1e-6);
  assert.ok(Math.abs(seat.position.z - WHEEL_SEAT_LOCAL[2]) < 1e-6);
  assert.ok(Math.abs(angleDiff(seat.yaw, WHEEL_SEAT_YAW)) < 1e-6);
});

test("walk-in pottery maps the wheel seat to the studio's city placement", () => {
  const pottery = WALK_INS.find((w) => w.venue === "pottery");
  assert.ok(pottery, "pottery walk-in placement exists");
  const { origin, yaw } = pottery.floor;
  const g = new THREE.Group();
  g.position.set(origin[0], origin[1], origin[2]);
  g.rotation.y = yaw;
  g.updateWorldMatrix(true, false);

  const seat = wheelSeatWorld(g.matrixWorld);
  const [cx, cz] = cityPoint(pottery.floor, [
    WHEEL_SEAT_LOCAL[0],
    WHEEL_SEAT_LOCAL[2],
  ]);
  assert.ok(Math.abs(seat.position.x - cx) < 1e-5);
  assert.ok(
    Math.abs(seat.position.y - (origin[1] + WHEEL_SEAT_LOCAL[1])) < 1e-5,
  );
  assert.ok(Math.abs(seat.position.z - cz) < 1e-5);
  assert.ok(Math.abs(angleDiff(seat.yaw, WHEEL_SEAT_YAW + yaw)) < 1e-5);
});

test("walk-in inset scale is applied to position without skewing yaw", () => {
  const g = new THREE.Group();
  g.position.set(100, 0.05, -268);
  g.rotation.y = Math.PI / 2;
  g.scale.set(0.99, 0.99, 0.99);
  g.updateWorldMatrix(true, false);

  const out = new THREE.Vector3();
  const seat = wheelSeatWorld(g.matrixWorld, out);
  assert.equal(seat.position, out);
  // local (0, 0.07, -0.45) scaled by 0.99 and rotated +90 deg around Y:
  // (x', z') = (z * sin(pi/2), z * cos(pi/2)) = (-0.45 * 0.99, 0)
  assert.ok(Math.abs(seat.position.x - (100 - 0.45 * 0.99)) < 1e-5);
  assert.ok(Math.abs(seat.position.y - (0.05 + 0.07 * 0.99)) < 1e-5);
  assert.ok(Math.abs(seat.position.z - -268) < 1e-5);
  assert.ok(Math.abs(angleDiff(seat.yaw, WHEEL_SEAT_YAW + Math.PI / 2)) < 1e-5);
});
