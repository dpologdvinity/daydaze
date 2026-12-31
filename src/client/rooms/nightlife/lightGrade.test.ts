// A room's per-frame light animation keeps the night grade's dim (#1910).

import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { setGraded } from "./lightGrade.ts";

test("the grade dim persists after the room frame update", () => {
  const light = new THREE.PointLight();
  light.userData.nightScale = 0.4;
  setGraded(light, 5);
  assert.equal(light.intensity, 2);
});

test("without a grade the room's value is written unchanged", () => {
  const light = new THREE.PointLight();
  setGraded(light, 5);
  assert.equal(light.intensity, 5);
});
