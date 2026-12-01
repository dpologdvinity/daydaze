// Tests for grip.ts: a carried bag's grip curls the fingers toward the palm,
// and letting go puts back whatever pose the clip left.

import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { HandGrip } from "./grip.ts";

/** A right hand at rest: fingers along -y from the wrist, spread along x,
 * and the thumb set forward (+z), so the palm faces +z. Like the doll's
 * rig, each finger has three bones and no fingertip bone. */
function hand() {
  const bones = new Map<string, THREE.Bone>();
  const add = (name: string, parent: THREE.Object3D, at: THREE.Vector3) => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.copy(at);
    parent.add(bone);
    bones.set(name, bone);
    return bone;
  };
  const root = new THREE.Group();
  const wrist = add("mixamorigRightHand", root, new THREE.Vector3(0, 1, 0));
  const xs = { Index: -0.03, Middle: -0.01, Ring: 0.01, Pinky: 0.03 };
  for (const [finger, x] of Object.entries(xs)) {
    let parent = add(
      `mixamorigRightHand${finger}1`,
      wrist,
      new THREE.Vector3(x, -0.09, 0),
    );
    for (const j of [2, 3])
      parent = add(
        `mixamorigRightHand${finger}${j}`,
        parent,
        new THREE.Vector3(0, -0.03, 0),
      );
  }
  let thumb = add(
    "mixamorigRightHandThumb1",
    wrist,
    new THREE.Vector3(-0.03, -0.02, 0.02),
  );
  for (const j of [2, 3])
    thumb = add(
      `mixamorigRightHandThumb${j}`,
      thumb,
      new THREE.Vector3(-0.01, -0.02, 0.01),
    );
  root.updateMatrixWorld(true);
  return { root, bones };
}

/** The fingertip: the end of the last bone, a segment past its head. */
const tip = (bones: Map<string, THREE.Bone>, finger: string) => {
  const bone = bones.get(`mixamorigRightHand${finger}3`);
  assert.ok(bone);
  bone.updateWorldMatrix(true, false);
  return bone.localToWorld(new THREE.Vector3(0, -0.03, 0));
};

test("a handle grip curls each fingertip toward the palm", () => {
  const { root, bones } = hand();
  const grip = new HandGrip(bones);
  const before = tip(bones, "Middle");
  grip.hold("handle");
  root.updateMatrixWorld(true);
  const after = tip(bones, "Middle");
  // the tip comes forward (the palm side) and back up toward the wrist,
  // curled in under the knuckles like a fist's
  assert.ok(after.z > before.z + 0.02, `z ${before.z} -> ${after.z}`);
  assert.ok(after.y > before.y + 0.03, `y ${before.y} -> ${after.y}`);
});

test("a clutch grip bends the fingers less than a handle", () => {
  const { root, bones } = hand();
  const grip = new HandGrip(bones);
  const rest = tip(bones, "Index");
  grip.hold("clutch");
  root.updateMatrixWorld(true);
  const clutch = tip(bones, "Index").distanceTo(rest);
  grip.release();
  grip.hold("handle");
  root.updateMatrixWorld(true);
  const handle = tip(bones, "Index").distanceTo(rest);
  assert.ok(clutch > 0.001 && clutch < handle, `${clutch} vs ${handle}`);
});

test("letting go restores the pose the clip left, not the rest pose", () => {
  const { bones } = hand();
  const grip = new HandGrip(bones);
  const ring = bones.get("mixamorigRightHandRing2");
  assert.ok(ring);
  // a held clip has posed the finger
  ring.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.4);
  const clip = ring.quaternion.clone();
  grip.hold("handle");
  assert.ok(ring.quaternion.angleTo(clip) > 0.1);
  grip.release();
  assert.ok(ring.quaternion.angleTo(clip) < 1e-6);
  // releasing again is harmless
  grip.release();
  assert.ok(ring.quaternion.angleTo(clip) < 1e-6);
});

test("a skeleton without fingers is left alone", () => {
  const bones = new Map([["mixamorigRightHand", new THREE.Bone()]]);
  const grip = new HandGrip(bones);
  grip.hold("handle");
  grip.release();
});

test("the last joint bends too, though the rig has no fingertip bone", () => {
  const { bones } = hand();
  const grip = new HandGrip(bones);
  for (const name of ["Middle3", "Thumb3"]) {
    const bone = bones.get(`mixamorigRightHand${name}`);
    assert.ok(bone);
    const rest = bone.quaternion.clone();
    grip.hold("handle");
    assert.ok(bone.quaternion.angleTo(rest) > 0.2, name);
    grip.release();
  }
});
