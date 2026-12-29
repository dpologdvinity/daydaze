// Tests for the doll animation helpers in anims.ts: the clip-file names, the
// failed-load path of loadPack, and BuiltPose, which drives a skeleton's bones
// from the 13 old pose groups over a built bone chain.
import assert from "node:assert/strict";
import { after, before, describe, mock, test } from "node:test";
import * as THREE from "three";
import { installDom } from "../../test-dom.ts";
import { isBone } from "../../world/guards.ts";
import type { Rig } from "../pose.ts";
import {
  BONE,
  BuiltPose,
  clipsFor,
  loadAnims,
  packFile,
  packsFor,
} from "./anims.ts";

/** A bone named like the doll's, added under `parent`. */
function bone(name: string, parent: THREE.Object3D, y = 0.1): THREE.Bone {
  const b = new THREE.Bone();
  b.name = name;
  b.position.set(0, y, 0);
  parent.add(b);
  return b;
}

/** A small skeleton under a rig node and a root: hips, spine, head, an arm with a finger and a leg. */
function skeleton() {
  const root = new THREE.Group();
  const node = new THREE.Group();
  root.add(node);
  const hips = bone(BONE.hips, node, 1);
  const spine = bone(BONE.spine, hips);
  const head = bone(BONE.head, spine);
  bone("mixamorigLeftArm", spine);
  const fore = bone("mixamorigLeftForeArm", spine);
  bone("mixamorigLeftHandIndex1", fore);
  bone("mixamorigLeftUpLeg", hips);
  bone("mixamorigIgnoredExtra", hips);
  const bones = new Map<string, THREE.Bone>();
  root.traverse((o) => {
    if (isBone(o)) bones.set(o.name, o);
  });
  return { root, hips, spine, head, bones };
}

/** A pose group turned by `y` radians (and lifted by `lift`, for the body). */
function group(y: number, lift = 0) {
  const g = new THREE.Group();
  g.quaternion.setFromEuler(new THREE.Euler(0, y, 0));
  g.position.set(0, lift, 0);
  return g;
}

test("packFile names a skeleton's core and extra packs", () => {
  assert.equal(packFile("", "core"), "/models/doll/anims.glb");
  assert.equal(packFile("-m", "core"), "/models/doll/anims-m.glb");
  assert.match(packFile("", "dance2"), /^\/models\/doll\/anims-.+\.glb$/);
});

describe("loadPack", () => {
  let restore: () => void = () => {};
  before(() => {
    restore = installDom();
  });
  after(() => restore());

  test("a failed fetch is logged, retried later, and leaves nothing loaded", async () => {
    const warn = mock.method(console, "warn", () => {});
    try {
      await loadAnims("-test");
      assert.equal(warn.mock.callCount(), 1);
      assert.equal(clipsFor("-test"), null);
      assert.equal(packsFor("-test").size, 0);
    } finally {
      warn.mock.restore();
    }
  });
});

describe("BuiltPose", () => {
  test("drives only the bones with a pose group, blending over the mixer", () => {
    const { root, hips, spine, head, bones } = skeleton();
    const pose = new BuiltPose(bones, root);
    const rig: Rig = { body: group(0.4, 0.2), head: group(0.3) };

    // weight 0 leaves everything alone
    pose.apply(rig, 0);
    assert.equal(hips.quaternion.angleTo(new THREE.Quaternion()), 0);

    pose.apply(rig, 1);
    // the hips take the body's turn; the spine, driven by the body too, stays
    // put relative to them, and the head turns on its own group on top
    assert.ok(
      Math.abs(hips.quaternion.angleTo(new THREE.Quaternion()) - 0.4) < 1e-6,
    );
    assert.ok(spine.quaternion.angleTo(new THREE.Quaternion()) < 1e-6);
    assert.ok(
      Math.abs(head.quaternion.angleTo(new THREE.Quaternion()) - 0.3) < 1e-6,
    );
    // the hips ride the body's offset
    assert.ok(hips.position.y > 1);

    // restore puts back what the mixer left; a second restore does nothing
    pose.restore();
    assert.equal(hips.quaternion.angleTo(new THREE.Quaternion()), 0);
    assert.equal(hips.position.y, 1);
    pose.restore();

    // a half blend lands between the mixer's pose and the built one
    pose.apply(rig, 0.5);
    const half = hips.quaternion.angleTo(new THREE.Quaternion());
    pose.restore();
    pose.apply(rig, 1);
    const full = hips.quaternion.angleTo(new THREE.Quaternion());
    assert.ok(half > 0 && half < full);
  });

  test("a missing group poses as identity and a missing body leaves the hips", () => {
    const { root, hips, spine, bones } = skeleton();
    const pose = new BuiltPose(bones, root);
    pose.apply({}, 1);
    assert.ok(spine.quaternion.angleTo(new THREE.Quaternion()) < 1e-6);
    assert.equal(hips.position.y, 1);
  });

  test("a skeleton with no hips has nothing to drive", () => {
    const root = new THREE.Group();
    const pose = new BuiltPose(new Map(), root);
    pose.apply({ body: group(0.5) }, 1);
    pose.restore();
  });
});
