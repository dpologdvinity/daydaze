// The garment cover masks leave the body's morph targets for a per-doll
// texture: the kept keys keep their names and values, and each worn mask gets
// its own channel (the shader discards per garment, #1747), moving nothing.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { takeTucks, TuckField, type Tuck, type Tucks } from "./tucks.ts";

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

/** The channel values of one vertex's two texels (A then B), 8 channels. */
function channels(data: Float32Array, vertex: number): number[] {
  return [...data.slice(vertex * 8, vertex * 8 + 8)];
}

test("the field gives each worn mask its own channel, the far body's after the near body's", () => {
  const near = takeTucks(body());
  const far = takeTucks(body());
  const field = new TuckField(near, 3, far, 3);
  field.wear(["tuck_tee", "tuck_jacket", "tuck_hat"]);
  const data = field.texture.image.data;
  assert.ok(data instanceof Float32Array);
  // tee covers vertices 0 and 1 (channel 0), jacket 1 and 2 (channel 1): a
  // vertex both cover keeps them apart, so no garment's mask is a union
  assert.deepEqual(channels(data, 0), [1, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(channels(data, 1), [1, 1, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(channels(data, 2), [0, 1, 0, 0, 0, 0, 0, 0]);
  // the far body starts at texel pair `farBase`
  assert.equal(field.farBase, 3);
  assert.deepEqual(channels(data, 4), [1, 1, 0, 0, 0, 0, 0, 0]);
  field.wear(["tuck_tee"]);
  assert.deepEqual(channels(data, 1), [1, 0, 0, 0, 0, 0, 0, 0]);
  field.wear([]);
  assert.ok(data.every((v) => v === 0));
});

test("a ninth garment shares the last channel instead of overflowing", () => {
  const tucks: Tucks = new Map(
    Array.from({ length: 9 }, (_, i): [string, Tuck] => [
      `tuck_g${i}`,
      { index: Uint32Array.of(i % 3) },
    ]),
  );
  const field = new TuckField(tucks, 3, null, 0);
  field.wear([...tucks.keys()]);
  const data = field.texture.image.data;
  assert.ok(data instanceof Float32Array);
  assert.deepEqual(channels(data, 0), [1, 0, 0, 1, 0, 0, 1, 0]);
  assert.equal(data.length, 1024 * 4);
});

test("cover keys hide covered skin without moving vertices or summing mask values", () => {
  const mesh = body();
  mesh.morphTargetDictionary = { smile: 0, cover_tee: 1, cover_jacket: 2 };
  const tucks = takeTucks(mesh);
  const field = new TuckField(tucks, 3, null, 0);
  field.wear(["tuck_tee", "tuck_jacket"]);
  const data = field.texture.image.data;
  assert.ok(data instanceof Float32Array);
  assert.deepEqual(channels(data, 1), [1, 1, 0, 0, 0, 0, 0, 0]);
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
