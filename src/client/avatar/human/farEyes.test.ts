// The distance eye proxy is derived from the shipped skinned eyes. Verify its
// cost, coverage, rigid bone weights, UVs and inherited facial-slider shifts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  BufferGeometry,
  Float32BufferAttribute,
  Uint16BufferAttribute,
  Vector3,
} from "three";
import { GLTFLoader, MeshoptDecoder } from "three-stdlib";
import { farEyeGeometry } from "./farEyes.ts";
import { FAR_EYE_TRIANGLES } from "../../../game/avatar/farEyes.ts";
import { isSkinnedMesh } from "../../world/guards.ts";

for (const file of ["body", "body-m"]) {
  test(`${file}: distant eyes retain the full eye extents and sliders`, async () => {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder());
    const bytes = Uint8Array.from(
      readFileSync(
        new URL(`../../../../public/models/doll/${file}.glb`, import.meta.url),
      ),
    );
    const { scene } = await loader.parseAsync(bytes.buffer, "");
    let found = 0;
    scene.traverse((mesh) => {
      if (
        !isSkinnedMesh(mesh) ||
        Array.isArray(mesh.material) ||
        mesh.material.name !== "eye"
      )
        return;
      found++;
      const source = mesh.geometry;
      const proxy = farEyeGeometry(source);
      assert.ok(proxy);
      assert.equal(proxy.index?.count, FAR_EYE_TRIANGLES * 3);
      source.computeBoundingBox();
      proxy.computeBoundingBox();
      assert.ok(source.boundingBox && proxy.boundingBox);
      assert.ok(
        proxy.boundingBox.min.distanceTo(source.boundingBox.min) < 0.001,
      );
      assert.ok(
        proxy.boundingBox.max.distanceTo(source.boundingBox.max) < 0.001,
      );
      const uv = proxy.getAttribute("uv");
      const positions = proxy.getAttribute("position");
      const joints = proxy.getAttribute("skinIndex");
      const weights = proxy.getAttribute("skinWeight");
      const centers = new Map<number, Vector3>();
      for (let vertex = 0; vertex < positions.count; vertex++) {
        assert.ok(uv.getX(vertex) >= 0 && uv.getX(vertex) <= 1);
        assert.ok(uv.getY(vertex) >= 0 && uv.getY(vertex) <= 1);
        const joint = joints.getX(vertex);
        assert.equal(weights.getX(vertex), 1);
        assert.equal(
          mesh.skeleton.bones[joint].name,
          positions.getX(vertex) > 0 ? "lEye" : "rEye",
        );
        if (uv.getX(vertex) === 0.5 && uv.getY(vertex) === 0.5)
          centers.set(
            joint,
            new Vector3().fromBufferAttribute(positions, vertex),
          );
      }
      assert.equal(centers.size, 2);
      assert.deepEqual(
        proxy.morphAttributes.position?.map((a) => a.name),
        source.morphAttributes.position?.map((a) => a.name),
      );
      assert.equal(proxy.morphTargetsRelative, true);
      const clone = mesh.clone();
      clone.geometry = proxy;
      assert.deepEqual(clone.morphTargetDictionary, mesh.morphTargetDictionary);
      for (const morph of proxy.morphAttributes.position ?? [])
        assert.ok(Array.from(morph.array).some((v) => v !== 0));
      proxy.dispose();
    });
    assert.equal(found, 1);
  });
}

test("absolute source morphs become the same rigid relative displacement", () => {
  const source = new BufferGeometry();
  const positions = [
    -0.04, 0, 0, -0.02, 0.02, 0.02, 0.02, 0, 0, 0.04, 0.02, 0.02,
  ];
  source.setAttribute("position", new Float32BufferAttribute(positions, 3));
  source.setAttribute(
    "skinIndex",
    new Uint16BufferAttribute(
      [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      4,
    ),
  );
  source.morphAttributes.position = [
    new Float32BufferAttribute(
      positions.map((value, i) => (i % 3 === 1 ? value + 0.01 : value)),
      3,
    ),
  ];
  const proxy = farEyeGeometry(source);
  assert.ok(proxy);
  const morph = proxy.morphAttributes.position?.[0];
  assert.ok(morph);
  for (let vertex = 0; vertex < morph.count; vertex++) {
    assert.ok(Math.abs(morph.getY(vertex) - 0.01) < 1e-5);
    assert.equal(morph.getX(vertex), 0);
    assert.equal(morph.getZ(vertex), 0);
  }
  proxy.dispose();
  source.dispose();
});

test("incomplete eye geometry cannot create an invalid proxy", () => {
  const geometry = new BufferGeometry();
  assert.equal(farEyeGeometry(geometry), null);
  geometry.setAttribute("position", new Float32BufferAttribute([0.1, 0, 0], 3));
  assert.equal(farEyeGeometry(geometry), null);
  geometry.setAttribute(
    "skinIndex",
    new Uint16BufferAttribute([0, 0, 0, 0], 4),
  );
  assert.equal(farEyeGeometry(geometry), null);
  geometry.dispose();
});
