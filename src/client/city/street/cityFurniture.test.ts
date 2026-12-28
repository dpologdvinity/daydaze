// Unit tests for CityFurniture's instancing and night-lighting helpers.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import * as THREE from "three";
import { installDom } from "../../test-dom.ts";

type CityFurnitureMod = typeof import("./CityFurniture.tsx");

describe("CityFurniture helpers", () => {
  let restoreDom: () => void;
  let prevLocation: PropertyDescriptor | undefined;
  let mod: CityFurnitureMod;

  before(async () => {
    restoreDom = installDom();
    prevLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
    Object.defineProperty(globalThis, "location", {
      value: window.location,
      configurable: true,
      writable: true,
    });
    mod = await import("./CityFurniture.tsx");
  });

  after(() => {
    if (prevLocation)
      Object.defineProperty(globalThis, "location", prevLocation);
    else Reflect.deleteProperty(globalThis, "location");
    restoreDom();
  });

  test("partsOf bakes transforms, applies tints and retexture overrides, and uses the first array material", () => {
    const root = new THREE.Group();
    root.add(new THREE.Object3D());

    const geomA = new THREE.BoxGeometry(1, 1, 1);
    const matA = new THREE.MeshStandardMaterial({
      name: "BenchSlats",
      color: "#808080",
    });
    const meshA = new THREE.Mesh(geomA, matA);
    meshA.position.set(2, 0, 0);

    const geomB = new THREE.BoxGeometry(1, 1, 1);
    const first = new THREE.MeshStandardMaterial({
      name: "Stone",
      color: "#ffffff",
    });
    const second = new THREE.MeshStandardMaterial({ name: "Unused" });
    const meshB = new THREE.Mesh(geomB, [first, second]);

    const geomC = new THREE.BoxGeometry(1, 1, 1);
    const basic = new THREE.MeshBasicMaterial({ color: "#ff0000" });
    const meshC = new THREE.Mesh(geomC, basic);

    root.add(meshA, meshB, meshC);

    const custom = new THREE.MeshStandardMaterial({
      name: "CustomSlats",
      color: "#336699",
    });
    const tint = new THREE.Color(0.5, 0.25, 1);
    const parts = mod.partsOf(root, tint, 4, (name) =>
      name === "BenchSlats" ? custom : undefined,
    );

    assert.equal(parts.length, 3);
    for (const part of parts) {
      assert.equal(part.count, 0);
      assert.equal(part.frustumCulled, false);
    }

    assert.equal(parts[0]?.material, custom);
    assert.ok(custom.userData.base instanceof THREE.Color);
    const expectedA = new THREE.Color("#336699").multiply(tint);
    assert.ok(Math.abs(custom.color.r - expectedA.r) < 1e-6);
    assert.ok(Math.abs(custom.color.g - expectedA.g) < 1e-6);
    assert.ok(Math.abs(custom.color.b - expectedA.b) < 1e-6);

    parts[0]?.geometry.computeBoundingBox();
    assert.ok(parts[0]?.geometry.boundingBox);
    assert.ok(Math.abs(parts[0].geometry.boundingBox.min.x - 1.5) < 1e-6);

    const stoneMat = parts[1]?.material;
    assert.ok(stoneMat instanceof THREE.MeshStandardMaterial);
    assert.notEqual(stoneMat, first);
    assert.ok(stoneMat.userData.base instanceof THREE.Color);
    assert.ok(Math.abs(stoneMat.color.r - 0.5) < 1e-6);
    assert.ok(Math.abs(stoneMat.color.g - 0.25) < 1e-6);
    assert.ok(Math.abs(stoneMat.color.b - 1) < 1e-6);
    // Source material is untouched.
    assert.equal(first.color.r, 1);
    assert.equal(first.color.g, 1);

    assert.ok(parts[2]?.material instanceof THREE.MeshBasicMaterial);

    for (const part of parts) {
      part.geometry.dispose();
      if (part.material instanceof THREE.Material) part.material.dispose();
    }
    geomA.dispose();
    geomB.dispose();
    geomC.dispose();
    matA.dispose();
    first.dispose();
    second.dispose();
    basic.dispose();
  });

  test("dimMeshes scales from userData.base and skips meshes without a base color", () => {
    const geom = new THREE.BoxGeometry(1, 1, 1);
    const withBase = new THREE.MeshStandardMaterial({ color: "#804020" });
    const original = withBase.color.clone();
    withBase.userData.base = original.clone();
    const withoutBase = new THREE.MeshStandardMaterial({ color: "#112233" });
    const basic = new THREE.MeshBasicMaterial({ color: "#445566" });

    const meshes = [
      new THREE.Mesh(geom, withBase),
      new THREE.Mesh(geom, withoutBase),
      new THREE.Mesh(geom, basic),
    ];

    mod.dimMeshes(meshes, 0.5);
    assert.ok(Math.abs(withBase.color.r - original.r * 0.5) < 1e-6);
    assert.ok(Math.abs(withBase.color.g - original.g * 0.5) < 1e-6);
    assert.ok(Math.abs(withBase.color.b - original.b * 0.5) < 1e-6);
    assert.ok(
      Math.abs(withoutBase.color.r - new THREE.Color("#112233").r) < 1e-6,
    );

    // Scaling back to 1 restores the original base instead of compounding.
    mod.dimMeshes(meshes, 1);
    assert.ok(Math.abs(withBase.color.r - original.r) < 1e-6);

    geom.dispose();
    withBase.dispose();
    withoutBase.dispose();
    basic.dispose();
  });

  test("glowVending updates only Vending_Machine standard materials", () => {
    const geom = new THREE.BoxGeometry(1, 1, 1);
    const vending = new THREE.MeshStandardMaterial({
      name: "Vending_Machine",
      emissiveIntensity: 0,
    });
    const other = new THREE.MeshStandardMaterial({
      name: "Bench",
      emissiveIntensity: 0.2,
    });
    const basic = new THREE.MeshBasicMaterial({ name: "Vending_Machine" });

    const meshes = [
      new THREE.Mesh(geom, vending),
      new THREE.Mesh(geom, other),
      new THREE.Mesh(geom, basic),
    ];

    mod.glowVending(meshes, 0.5);
    assert.ok(Math.abs(vending.emissiveIntensity - 0.7) < 1e-6);
    assert.ok(Math.abs(other.emissiveIntensity - 0.2) < 1e-6);

    mod.glowVending(meshes, 1);
    assert.ok(Math.abs(vending.emissiveIntensity - 1.4) < 1e-6);

    geom.dispose();
    vending.dispose();
    other.dispose();
    basic.dispose();
  });
});
