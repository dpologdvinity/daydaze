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
  topTriangleOffenders,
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

test("topTriangleOffenders sorts indexed, non-indexed, and instanced meshes by total triangles", () => {
  const scene = new THREE.Scene();

  // Indexed box: 12 triangles
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
  );
  box.name = "single-box";
  scene.add(box);

  // Non-indexed triangle soup: 2 triangles
  const nonIndexedGeo = new THREE.BufferGeometry();
  nonIndexedGeo.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(new Array<number>(18).fill(0), 3),
  );
  const soup = new THREE.Mesh(nonIndexedGeo, new THREE.MeshBasicMaterial());
  soup.name = "soup";
  scene.add(soup);

  // Instanced box: 12 * 5 = 60 triangles
  const instanced = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
    5,
  );
  instanced.name = "boxes";
  const group = new THREE.Group();
  group.name = "props";
  group.add(instanced);
  scene.add(group);

  // Hidden mesh and zero-instance batch should be excluded
  const hidden = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
  );
  hidden.visible = false;
  scene.add(hidden);

  const hiddenGroup = new THREE.Group();
  hiddenGroup.visible = false;
  hiddenGroup.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial(),
    ),
  );
  scene.add(hiddenGroup);

  const emptyBatch = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
    0,
  );
  scene.add(emptyBatch);

  const top = topTriangleOffenders(scene, 2);
  assert.equal(top.length, 2);
  assert.equal(top[0].name, "boxes");
  assert.equal(top[0].instances, 5);
  assert.equal(top[0].triangles, 60);
  assert.equal(top[0].path, "Scene > props > boxes");
  assert.ok(Math.abs(top[0].share - 60 / 74) < 1e-9);
  assert.equal(top[1].name, "single-box");
  assert.equal(top[1].instances, 1);
  assert.equal(top[1].triangles, 12);

  const all = topTriangleOffenders(scene, 10);
  assert.equal(all.length, 3);
  assert.equal(all[2].name, "soup");
  assert.equal(all[2].triangles, 2);

  assert.deepEqual(topTriangleOffenders(scene, 0), []);
  assert.deepEqual(topTriangleOffenders(new THREE.Scene(), 10), []);
});

test("topTriangleOffenders respects geometry.drawRange and empty geometries", () => {
  const scene = new THREE.Scene();

  const partialGeo = new THREE.BoxGeometry(1, 1, 1);
  partialGeo.setDrawRange(6, 12);
  const partial = new THREE.Mesh(partialGeo, new THREE.MeshBasicMaterial());
  partial.name = "partial";
  scene.add(partial);

  const zeroRangeGeo = new THREE.BoxGeometry(1, 1, 1);
  zeroRangeGeo.setDrawRange(0, 0);
  scene.add(new THREE.Mesh(zeroRangeGeo, new THREE.MeshBasicMaterial()));

  const clampedGeo = new THREE.BoxGeometry(1, 1, 1);
  clampedGeo.setDrawRange(100, 50);
  scene.add(new THREE.Mesh(clampedGeo, new THREE.MeshBasicMaterial()));

  const emptyGeo = new THREE.BufferGeometry();
  scene.add(new THREE.Mesh(emptyGeo, new THREE.MeshBasicMaterial()));

  const top = topTriangleOffenders(scene, 10);
  assert.equal(top.length, 1);
  assert.equal(top[0].name, "partial");
  assert.equal(top[0].triangles, 4);
  assert.equal(top[0].share, 1);
});
