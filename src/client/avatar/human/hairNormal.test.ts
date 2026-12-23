// keptNormal: a hair material rebuilt from a glTF source keeps the loader's
// flipped normal scale, and a source without a normal map gives none.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { keptNormal } from "./hairNormal.ts";

test("a kept normal map keeps the loader's flipped green channel", () => {
  const old = new THREE.MeshStandardMaterial({
    normalMap: new THREE.Texture(),
  });
  // what GLTFLoader does for a mesh without tangents
  old.normalScale.y = -1;
  const kept = keptNormal(old);
  assert.equal(kept.normalMap, old.normalMap);
  assert.deepEqual(kept.normalScale?.toArray(), [1, -1]);
  // a copy: the rebuilt material can't change the source's
  assert.notEqual(kept.normalScale, old.normalScale);
  const rebuilt = new THREE.MeshStandardMaterial(kept);
  assert.equal(rebuilt.normalScale.y, -1);
});

test("a source without a normal map gives none", () => {
  assert.deepEqual(keptNormal(new THREE.MeshStandardMaterial()), {
    normalMap: null,
  });
  assert.deepEqual(keptNormal(null), { normalMap: null });
});
