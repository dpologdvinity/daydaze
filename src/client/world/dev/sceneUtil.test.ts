// Scene walks for the dev panel: the tree search and the instance box.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  applyWireframe,
  countLights,
  countObjects,
  isDirectLight,
  objectBox,
  objectPath,
  searchScene,
} from "./sceneUtil.ts";

test("searchScene matches names and types, capped, with the full count", () => {
  const scene = new THREE.Scene();
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh();
    m.name = `lamp-${i}`;
    scene.add(m);
  }
  scene.add(new THREE.PointLight());
  const lamps = searchScene(scene, "LAMP", 3);
  assert.equal(lamps.total, 5);
  assert.equal(lamps.hits.length, 3);
  assert.equal(searchScene(scene, "pointlight", 10).total, 1);
  assert.equal(searchScene(scene, "scene", 10).total, 0); // never the root
});

test("objectBox boxes one instance, not the whole batch", () => {
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
    2,
  );
  mesh.setMatrixAt(0, new THREE.Matrix4());
  mesh.setMatrixAt(1, new THREE.Matrix4().makeTranslation(10, 0, 0));
  const box = objectBox(mesh, 1, new THREE.Box3());
  assert.deepEqual(box.min.toArray(), [9.5, -0.5, -0.5]);
  assert.deepEqual(box.max.toArray(), [10.5, 0.5, 0.5]);
});

test("objectPath names each level by name or type", () => {
  const scene = new THREE.Scene();
  const group = new THREE.Group();
  group.name = "shop";
  const mesh = new THREE.Mesh();
  group.add(mesh);
  scene.add(group);
  assert.equal(objectPath(mesh), "Scene > shop > Mesh");
});

test("applyWireframe flips wireframe on every material, arrays included", () => {
  const scene = new THREE.Scene();
  const single = new THREE.MeshStandardMaterial();
  const a = new THREE.MeshBasicMaterial();
  const b = new THREE.MeshLambertMaterial();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(), single));
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(), [a, b]));
  // a material without a boolean wireframe is skipped, not given one
  const sprite = new THREE.SpriteMaterial();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(), sprite));
  applyWireframe(scene, true);
  assert.deepEqual(
    [single.wireframe, a.wireframe, b.wireframe],
    [true, true, true],
  );
  assert.equal("wireframe" in sprite, false);
  applyWireframe(scene, false);
  assert.equal(single.wireframe, false);
  assert.equal(a.wireframe, false);
});

test("countObjects counts the scene itself and every descendant", () => {
  const scene = new THREE.Scene();
  const group = new THREE.Group();
  group.add(new THREE.Mesh(), new THREE.Mesh());
  scene.add(group);
  assert.equal(countObjects(scene), 4);
});

test("countLights counts direct lights only, even at zero intensity", () => {
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(), new THREE.HemisphereLight());
  scene.add(new THREE.PointLight(0xffffff, 0));
  scene.add(new THREE.SpotLight(), new THREE.DirectionalLight());
  scene.add(new THREE.RectAreaLight());
  assert.equal(countLights(scene), 4);
  assert.equal(isDirectLight(new THREE.AmbientLight()), false);
  assert.equal(isDirectLight(new THREE.Mesh()), false);
});

test("objectBox boxes a plain object, and an instanced mesh without an instance", () => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
  mesh.position.set(5, 0, 0);
  mesh.updateMatrixWorld(true);
  assert.deepEqual(
    objectBox(mesh, 0, new THREE.Box3()).min.toArray(),
    [4, -1, -1],
  );
  const batch = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
    1,
  );
  batch.setMatrixAt(0, new THREE.Matrix4().makeTranslation(7, 0, 0));
  batch.instanceMatrix.needsUpdate = true;
  // no instance picked: the whole batch's box
  const whole = objectBox(batch, null, new THREE.Box3());
  assert.deepEqual(whole.min.toArray(), [6.5, -0.5, -0.5]);
});
