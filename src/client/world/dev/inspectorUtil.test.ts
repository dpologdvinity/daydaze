// Tests for the dev panel's inspector pure helpers: type filters, geometry
// stats, texture summaries, material user counts, and the transform edit ledger.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  countMaterialUsers,
  createDiffLedger,
  geometryStats,
  materialTextures,
  objectMatchesTypeFilter,
} from "./inspectorUtil.ts";

test("objectMatchesTypeFilter classifies meshes, instanced meshes, lights, cameras and groups", () => {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(),
  );
  const instanced = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(),
    3,
  );
  const light = new THREE.PointLight();
  const camera = new THREE.PerspectiveCamera();
  const group = new THREE.Group();

  for (const obj of [mesh, instanced, light, camera, group]) {
    assert.equal(objectMatchesTypeFilter(obj, "all"), true);
  }

  assert.equal(objectMatchesTypeFilter(mesh, "mesh"), true);
  assert.equal(objectMatchesTypeFilter(instanced, "mesh"), false);
  assert.equal(objectMatchesTypeFilter(instanced, "instanced"), true);
  assert.equal(objectMatchesTypeFilter(mesh, "instanced"), false);

  assert.equal(objectMatchesTypeFilter(light, "light"), true);
  assert.equal(objectMatchesTypeFilter(mesh, "light"), false);

  assert.equal(objectMatchesTypeFilter(camera, "camera"), true);
  assert.equal(objectMatchesTypeFilter(light, "camera"), false);

  assert.equal(objectMatchesTypeFilter(group, "group"), true);
  assert.equal(objectMatchesTypeFilter(camera, "group"), false);
});

test("geometryStats reads indexed, non-indexed, instanced and non-triangle nodes", () => {
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
  );
  const boxStats = geometryStats(box);
  assert.deepEqual(boxStats, {
    vertices: 24,
    triangles: 12,
    instances: 1,
    indexed: true,
  });

  const nonIndexedGeo = new THREE.BufferGeometry();
  nonIndexedGeo.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(9), 3),
  );
  const tri = new THREE.Mesh(nonIndexedGeo, new THREE.MeshBasicMaterial());
  assert.deepEqual(geometryStats(tri), {
    vertices: 3,
    triangles: 1,
    instances: 1,
    indexed: false,
  });

  const inst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
    5,
  );
  assert.equal(geometryStats(inst)?.instances, 5);

  const pts = new THREE.Points(nonIndexedGeo, new THREE.PointsMaterial());
  assert.deepEqual(geometryStats(pts), {
    vertices: 3,
    triangles: 0,
    instances: 1,
    indexed: false,
  });

  assert.equal(geometryStats(new THREE.Group()), null);
  assert.equal(geometryStats(new THREE.PointLight()), null);
});

test("materialTextures extracts assigned slots, sizes and wrap modes", () => {
  const map = new THREE.Texture();
  map.name = "albedo";
  map.image = { width: 512, height: 256 };
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const normalMap = new THREE.Texture();
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.MirroredRepeatWrapping;

  const mat = new THREE.MeshStandardMaterial({ map, normalMap });
  const list = materialTextures(mat);
  assert.equal(list.length, 2);
  assert.deepEqual(list[0], {
    slot: "map",
    name: "albedo",
    width: 512,
    height: 256,
    wrap: "repeat",
  });
  assert.deepEqual(list[1], {
    slot: "normalMap",
    name: "normalMap",
    width: 0,
    height: 0,
    wrap: "clamp/mirror",
  });
});

test("countMaterialUsers counts each referencing object once", () => {
  const scene = new THREE.Scene();
  const shared = new THREE.MeshStandardMaterial();
  const other = new THREE.MeshStandardMaterial();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(), shared));
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(), [shared, shared]));
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(), other));
  scene.add(new THREE.Group());
  assert.equal(countMaterialUsers(scene, shared), 2);
  assert.equal(countMaterialUsers(scene, other), 1);
});

test("createDiffLedger deduplicates by uuid, formats report and clears", () => {
  const ledger = createDiffLedger();
  assert.equal(ledger.size(), 0);
  assert.equal(ledger.format(), "");

  ledger.record({
    uuid: "u1",
    path: "Scene > lamp",
    jsx: "position={[1, 2, 3]} rotation={[0, 0, 0]} scale={[1, 1, 1]}",
  });
  ledger.record({
    uuid: "u2",
    path: "Scene > chair",
    jsx: "position={[4, 0, 2]} rotation={[0, 1.571, 0]} scale={[1, 1, 1]}",
  });
  ledger.record({
    uuid: "u1",
    path: "Scene > lamp",
    jsx: "position={[1.5, 2, 3]} rotation={[0, 0, 0]} scale={[1, 1, 1]}",
  });

  assert.equal(ledger.size(), 2);
  assert.equal(
    ledger.format(),
    [
      "// Scene > lamp\nposition={[1.5, 2, 3]} rotation={[0, 0, 0]} scale={[1, 1, 1]}",
      "// Scene > chair\nposition={[4, 0, 2]} rotation={[0, 1.571, 0]} scale={[1, 1, 1]}",
    ].join("\n\n"),
  );

  ledger.clear();
  assert.equal(ledger.size(), 0);
  assert.equal(ledger.format(), "");
});
