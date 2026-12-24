// The fitted motorcycle jacket and its repaints retain their thin seams after
// meshopt compression, together with the shared rig and body morphs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Vector3 } from "three";
import { GLTFLoader, MeshoptDecoder } from "three-stdlib";
import { readGlb, writeGlb } from "../../../../scripts/pruneMorphs.ts";
import { isSkinnedMesh } from "../../world/guards.ts";

test("both full-detail jacket rigs retain triangles with positive area", async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder());
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (const id of [
    "moto-jacket",
    "track-jacket",
    "bomber",
    "courier-jacket",
  ]) {
    for (const suffix of ["", "-m"]) {
      const file = `outer-${id}${suffix}.glb`;
      const { json, bin } = readGlb(
        readFileSync(
          new URL(`../../../../public/models/doll/${file}`, import.meta.url),
        ),
      );
      // Geometry QA runs in Node without a browser image decoder.
      for (const mesh of json.meshes)
        for (const primitive of mesh.primitives)
          Reflect.deleteProperty(primitive, "material");
      const bytes = Uint8Array.from(writeGlb(json, bin));
      const { scene } = await loader.parseAsync(bytes.buffer, "");
      let triangles = 0;
      let collapsed = 0;
      scene.traverse((object) => {
        if (!isSkinnedMesh(object)) return;
        const position = object.geometry.getAttribute("position");
        const index = object.geometry.getIndex();
        assert.ok(index, file);
        triangles += index.count / 3;
        for (let i = 0; i < index.count; i += 3) {
          a.fromBufferAttribute(position, index.getX(i));
          b.fromBufferAttribute(position, index.getX(i + 1));
          c.fromBufferAttribute(position, index.getX(i + 2));
          if (b.sub(a).cross(c.sub(a)).length() < 1e-10) collapsed++;
        }
      });
      assert.equal(triangles, 4726, file);
      assert.equal(collapsed, 0, file);
    }
  }
});
