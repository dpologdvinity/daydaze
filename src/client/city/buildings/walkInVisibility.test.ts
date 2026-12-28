// Walk-in contents draw on the low tier when the camera can see into them.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { WALK_INS } from "../../../game/city/buildings/walkIns.ts";
import { walkInVisibility } from "./walkInVisibility.ts";

const pulse = WALK_INS.find((walkIn) => walkIn.venue === "pulse");
if (!pulse) throw new Error("Pulse needs a walk-in placement");

const visible = walkInVisibility(pulse);

function cameraAt(
  eye: readonly [number, number, number],
  target: readonly [number, number, number],
): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(38, 1.6, 0.05, 160);
  camera.position.set(...eye);
  camera.lookAt(...target);
  camera.updateMatrixWorld();
  return camera;
}

test("Nightlife Row skips Pulse when the club's doorway is behind the camera", () => {
  assert.equal(visible(cameraAt([113.6, 1.2, 13.1], [113, 0.9, 9])), false);
});

test("Pulse stays visible through the doorway and from inside", () => {
  assert.equal(visible(cameraAt([113.6, 1.2, 13.1], [113, 1.2, 21])), true);
  assert.equal(visible(cameraAt([113, 1.2, 13.98], [113, 1.2, 21])), true);
  assert.equal(visible(cameraAt([113, 1.2, 18], [114, 1.2, 22])), true);
});

test("a storefront stays visible through a window when its door is out of view", () => {
  const shop = WALK_INS.find((walkIn) => walkIn.venue === "filipino-joint");
  if (!shop) throw new Error("Filipino Joint needs a walk-in placement");
  const shopVisible = walkInVisibility(shop);
  assert.equal(
    shopVisible(cameraAt([-312, 1.5, 47.7], [-309, 1.5, 47.7])),
    true,
  );
});

test("an opening can reveal the room even when it is closer than the near clip", () => {
  const camera = cameraAt([113, 1.2, 13.75], [113, 1.2, 21]);
  camera.near = 0.5;
  camera.updateProjectionMatrix();
  assert.equal(visible(camera), true);
});
