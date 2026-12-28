// Shipped vendor models stay life-sized after meshopt decoding and instancing.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { installDom } from "../../test-dom.ts";
import { bakedGeometry } from "../../world/bakedGeometry.ts";
import { isMesh } from "../../world/guards.ts";

for (const [name, min, max] of [
  ["truck", [4, 2.7, 2], [6.5, 3.6, 2.6]],
  ["cart", [1.4, 2, 1.3], [2, 2.6, 2]],
] as const) {
  test(`${name} fits street scale with its exported node transforms baked`, async () => {
    const bytes = readFileSync(
      new URL(`../../../../public/models/vendors/${name}.glb`, import.meta.url),
    );
    const gltf = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ),
        "",
      );
    gltf.scene.updateMatrixWorld(true);
    const bounds = new THREE.Box3();
    gltf.scene.traverse((mesh) => {
      if (!isMesh(mesh)) return;
      const geometry = bakedGeometry(mesh);
      geometry.computeBoundingBox();
      assert.ok(geometry.boundingBox);
      bounds.union(geometry.boundingBox);
      geometry.dispose();
    });
    const size = bounds.getSize(new THREE.Vector3()).toArray();
    for (let i = 0; i < 3; i++)
      assert.ok(size[i] >= min[i] && size[i] <= max[i], `${name}: ${size}`);
    assert.ok(Math.abs(bounds.min.y) < 0.01, "wheels rest on the ground");
  });
}

describe("partsOf disables transmissive materials to avoid a second city pass", () => {
  let restoreDom: () => void;
  let prevLocation: PropertyDescriptor | undefined;
  let partsOf: (typeof import("./CityFurniture.tsx"))["partsOf"];

  before(async () => {
    restoreDom = installDom();
    prevLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
    Object.defineProperty(globalThis, "location", {
      value: window.location,
      configurable: true,
      writable: true,
    });
    ({ partsOf } = await import("./CityFurniture.tsx"));
  });
  after(() => {
    if (prevLocation)
      Object.defineProperty(globalThis, "location", prevLocation);
    else Reflect.deleteProperty(globalThis, "location");
    restoreDom();
  });

  test("converts uniform transmissive glass using transmission strength without mutating the source", () => {
    const source = new THREE.MeshPhysicalMaterial({
      transmission: 1,
      opacity: 1,
    });
    const lowTransmission = new THREE.MeshPhysicalMaterial({
      transmission: 0.2,
      opacity: 1,
    });
    const opaqueGlass = new THREE.MeshPhysicalMaterial({
      transmission: 0.8,
      opacity: 0.15,
    });
    const maskedMap = new THREE.Texture();
    const maskedGlass = new THREE.MeshPhysicalMaterial({
      transmission: 1,
      transmissionMap: maskedMap,
      opacity: 1,
    });
    const group = new THREE.Group();
    const geom = new THREE.BoxGeometry(1, 1, 1);
    group.add(
      new THREE.Mesh(geom, source),
      new THREE.Mesh(geom, lowTransmission),
      new THREE.Mesh(geom, opaqueGlass),
      new THREE.Mesh(geom, maskedGlass),
    );

    const parts = partsOf(group, null, 1);
    assert.equal(parts.length, 4);

    for (const [i, expectedOpacity] of [0.3, 0.86, 0.15].entries()) {
      const mat = parts[i]?.material;
      assert.ok(mat instanceof THREE.MeshPhysicalMaterial);
      assert.equal(mat.transmission, 0);
      assert.equal(mat.transparent, true);
      assert.equal(mat.depthWrite, false);
      assert.ok(
        Math.abs(mat.opacity - expectedOpacity) < 1e-6,
        `expected ${expectedOpacity}, got ${mat.opacity}`,
      );
      parts[i]?.geometry.dispose();
      mat.dispose();
    }

    const maskedPart = parts[3]?.material;
    assert.ok(maskedPart instanceof THREE.MeshPhysicalMaterial);
    assert.equal(maskedPart.transmission, 1);
    assert.equal(maskedPart.transmissionMap, maskedMap);
    assert.equal(maskedPart.transparent, false);
    assert.equal(maskedPart.depthWrite, true);
    assert.equal(maskedPart.opacity, 1);
    parts[3]?.geometry.dispose();
    maskedPart.dispose();

    assert.equal(source.transmission, 1);
    assert.equal(source.opacity, 1);
    assert.equal(lowTransmission.transmission, 0.2);
    assert.equal(lowTransmission.opacity, 1);
    source.dispose();
    lowTransmission.dispose();
    opaqueGlass.dispose();
    maskedGlass.dispose();
    maskedMap.dispose();
    geom.dispose();
  });
});
