// The city's arrival shot follows where she arrived, not the plaza.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { arrivalShot } from "./arrivalShot.ts";

const shot = {
  eye: new THREE.Vector3(-16, 14, 43),
  look: new THREE.Vector3(16, 10, -25),
};

test("arriving at the spawn leaves the shot where it was", () => {
  const s = arrivalShot(shot, [8, 12], [8, 12]);
  assert.deepEqual(s.eye.toArray(), [-16, 14, 43]);
  assert.deepEqual(s.look.toArray(), [16, 10, -25]);
});

test("arriving at the beach moves the whole shot there, keeping its height and angle", () => {
  const s = arrivalShot(shot, [24, 290], [8, 12]);
  assert.deepEqual(s.eye.toArray(), [0, 14, 321]);
  assert.deepEqual(s.look.toArray(), [32, 10, 253]);
  // the stored shot is untouched
  assert.deepEqual(shot.eye.toArray(), [-16, 14, 43]);
});
