// The lab's view tools must restore every material and visibility they touch.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { ViewTools, isViewMode } from "./viewTools.ts";

function rig() {
  const root = new THREE.Group();
  const make = (part: string, key: string) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial(),
    );
    mesh.userData.appearancePart = part;
    mesh.userData.appearanceKey = key;
    root.add(mesh);
    return mesh;
  };
  const hair = make("hair:bob", "hair:bob/0");
  const shirt = make("clothes:tee", "clothes:tee/0");
  const hidden = make("clothes:belt", "clothes:belt/0");
  hidden.visible = false;
  return { root, hair, shirt, hidden };
}

test("a view mode swaps the materials and shaded puts them back", () => {
  const { root, hair, shirt } = rig();
  const hairMaterial = hair.material;
  const tools = new ViewTools();
  tools.apply(root, "wireframe", null);
  assert.ok(hair.material instanceof THREE.MeshBasicMaterial);
  assert.equal(hair.material, shirt.material);
  tools.apply(root, "shaded", null);
  assert.equal(hair.material, hairMaterial);
  tools.dispose();
});

test("isolating a piece hides the rest, and restores what was hidden before", () => {
  const { root, hair, shirt, hidden } = rig();
  const tools = new ViewTools();
  tools.apply(root, "shaded", "clothes:tee");
  assert.deepEqual(
    [hair.visible, shirt.visible, hidden.visible],
    [false, true, false],
  );
  tools.apply(root, "shaded", "clothes:tee/0");
  assert.equal(shirt.visible, true);
  tools.apply(root, "shaded", null);
  assert.deepEqual(
    [hair.visible, shirt.visible, hidden.visible],
    [true, true, false],
  );
  tools.dispose();
});

test("a debug view never reveals a piece that was already hidden", () => {
  const { root, hidden } = rig();
  const tools = new ViewTools();
  tools.apply(root, "xray", null);
  assert.equal(hidden.visible, false);
  tools.dispose();
});

test("a change made while a tool is on (Show this piece) survives turning it off", () => {
  const { root, hair, hidden } = rig();
  const tools = new ViewTools();
  tools.apply(root, "wireframe", null);
  hair.visible = false;
  hidden.visible = true;
  tools.apply(root, "wireframe", null);
  assert.deepEqual([hair.visible, hidden.visible], [false, true]);
  tools.apply(root, "shaded", null);
  assert.deepEqual([hair.visible, hidden.visible], [false, true]);
  tools.dispose();
});

test("meshes that appear later are picked up, then restored", () => {
  const { root } = rig();
  const tools = new ViewTools();
  tools.apply(root, "xray", null);
  const late = new THREE.Mesh(
    new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial(),
  );
  const original = late.material;
  root.add(late);
  tools.apply(root, "xray", null);
  assert.notEqual(late.material, original);
  tools.dispose();
  assert.equal(late.material, original);
});

test("isViewMode accepts only the listed modes", () => {
  assert.equal(isViewMode("normals"), true);
  assert.equal(isViewMode("toon"), false);
});
