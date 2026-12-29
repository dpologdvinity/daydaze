// The garment cover masks leave the body's morph targets for a per-doll
// texture: the kept keys keep their names and values, and the worn masks
// union per vertex in alpha, moving nothing.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { takeTucks, TuckField } from "./tucks.ts";

/** A 3-vertex mesh with a face key and two tucks, as GLTFLoader makes them. */
function body() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(new Array(9).fill(0), 3),
  );
  const target = (...xyz: number[]) => new THREE.Float32BufferAttribute(xyz, 3);
  geometry.morphAttributes.position = [
    target(0, 0, 0, 0, 0, 0, 0, 0, 0.1), // smile
    target(-0.01, 0, 0, -0.02, 0, 0, 0, 0, 0), // tuck_tee
    target(0, 0, 0, -0.03, 0, 0, 0, -0.04, 0), // tuck_jacket
  ];
  // GLTFLoader gives a target without normals the base normal attribute
  const normal = new THREE.Float32BufferAttribute(
    new Float32Array(9).fill(1),
    3,
  );
  geometry.morphAttributes.normal = [normal, normal, normal];
  geometry.morphTargetsRelative = true;
  const mesh = new THREE.Mesh(geometry);
  mesh.morphTargetDictionary = { smile: 0, tuck_tee: 1, tuck_jacket: 2 };
  mesh.morphTargetInfluences = [0.5, 0, 1];
  return mesh;
}

test("takeTucks moves the tucks off the morph targets", () => {
  const mesh = body();
  const tucks = takeTucks(mesh);
  assert.deepEqual([...tucks.keys()], ["tuck_tee", "tuck_jacket"]);
  assert.equal(mesh.geometry.morphAttributes.position?.length, 1);
  assert.equal(mesh.geometry.morphAttributes.normal?.length, 1);
  assert.deepEqual(mesh.morphTargetDictionary, { smile: 0 });
  assert.deepEqual(mesh.morphTargetInfluences, [0.5]);
  // only the vertices a tuck moves are kept
  assert.deepEqual([...(tucks.get("tuck_jacket")?.index ?? [])], [1, 2]);
});

test("takeTucks runs once per geometry: a second call returns the same tucks", () => {
  const mesh = body();
  const first = takeTucks(mesh);
  const clone = mesh.clone();
  assert.equal(takeTucks(clone), first);
  assert.equal(takeTucks(mesh), first);
  assert.deepEqual(clone.morphTargetDictionary, { smile: 0 });
});

test("the field marks the worn masks, the far body's after the near body's", () => {
  const near = takeTucks(body());
  const far = takeTucks(body());
  const field = new TuckField(near, 3, far, 3);
  field.wear(["tuck_tee", "tuck_jacket", "tuck_hat"]);
  const data = field.texture.image.data;
  assert.ok(data instanceof Float32Array);
  // xyz stays 0 everywhere: nothing moves
  assert.deepEqual(
    [...data.slice(0, 24)],
    [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
  );
  field.wear(["tuck_tee"]);
  assert.deepEqual(
    [...data.slice(0, 12)].filter((_, i) => i % 4 === 3),
    [1, 1, 0],
  );
  assert.equal(field.farBase, 3);
  field.wear([]);
  assert.ok(data.every((v) => v === 0));
});

test("cover keys hide covered skin without moving vertices or summing mask values", () => {
  const mesh = body();
  mesh.morphTargetDictionary = { smile: 0, cover_tee: 1, cover_jacket: 2 };
  const tucks = takeTucks(mesh);
  const field = new TuckField(tucks, 3, null, 0);
  field.wear(["tuck_tee", "tuck_jacket"]);
  const data = field.texture.image.data;
  assert.ok(data instanceof Float32Array);
  assert.deepEqual(
    [...data.slice(0, 12)],
    [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
  );
  field.wear([]);
  assert.ok(data.every((v) => v === 0));
});

test("only literal tuck and cover prefixes are removed from morph targets", () => {
  const mesh = body();
  mesh.morphTargetDictionary = {
    tuckSmile: 0,
    cover_tee: 1,
    smile_cover_jacket: 2,
  };
  const tucks = takeTucks(mesh);
  assert.deepEqual([...tucks.keys()], ["tuck_tee"]);
  assert.deepEqual([...(tucks.get("tuck_tee")?.index ?? [])], [0, 1]);
  assert.deepEqual(mesh.morphTargetDictionary, {
    tuckSmile: 0,
    smile_cover_jacket: 1,
  });
  assert.deepEqual(mesh.morphTargetInfluences, [0.5, 1]);
});
