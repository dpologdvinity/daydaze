// The lab's local GLB import: container checks that refuse external files,
// loading a real (hand-built) GLB, native fitting and disposal.
// cspell:words yfov znear
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import {
  MAX_GLB_BYTES,
  checkGlb,
  disposeImported,
  loadLocalGlb,
  nativeFit,
} from "./importGlb.ts";

/** A GLB container around `json` and a 36-byte triangle (3 float positions). */
function glb(
  json: unknown,
  opts: { version?: number; lengthOffset?: number } = {},
) {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonLen = Math.ceil(text.length / 4) * 4;
  const bin = new Float32Array([0, 0, 0, 1, 0, 0, 0, 2, 0]);
  const total = 12 + 8 + jsonLen + 8 + bin.byteLength;
  const out = new ArrayBuffer(total);
  const view = new DataView(out);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, opts.version ?? 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLen + (opts.lengthOffset ?? 0), true);
  view.setUint32(16, 0x4e4f534a, true);
  const bytes = new Uint8Array(out);
  bytes.fill(0x20, 20, 20 + jsonLen);
  bytes.set(text, 20);
  view.setUint32(20 + jsonLen, bin.byteLength, true);
  view.setUint32(24 + jsonLen, 0x004e4942, true);
  bytes.set(new Uint8Array(bin.buffer), 28 + jsonLen);
  return out;
}

/** glTF JSON for one triangle mesh; `extra` adds nodes and top-level keys. */
function triangle(
  extra: Record<string, unknown> = {},
  nodes: unknown[] = [{ mesh: 0, name: "tri" }],
  morphs = false,
) {
  return {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes: [
      {
        primitives: [
          {
            attributes: { POSITION: 0 },
            ...(morphs ? { targets: [{ POSITION: 0 }, { POSITION: 0 }] } : {}),
          },
        ],
        ...(morphs ? { extras: { targetNames: ["smile", "blink"] } } : {}),
      },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: "VEC3",
        min: [0, 0, 0],
        max: [1, 2, 0],
      },
    ],
    bufferViews: [{ buffer: 0, byteLength: 36 }],
    buffers: [{ byteLength: 36 }],
    ...extra,
  };
}

const file = (data: ArrayBuffer, name = "thing.glb") => new File([data], name);

test("checkGlb accepts a self-contained GLB, data URIs included", () => {
  checkGlb(glb(triangle()));
  checkGlb(
    glb(
      triangle({
        images: [{ uri: "data:image/png;base64,AAAA" }],
        buffers: [
          { byteLength: 36, uri: "data:application/octet-stream;base64,AA" },
        ],
      }),
    ),
  );
});

test("checkGlb refuses oversized, truncated and foreign containers", () => {
  assert.throws(
    () => checkGlb(new ArrayBuffer(MAX_GLB_BYTES + 1)),
    /smaller than 80 MB/,
  );
  assert.throws(() => checkGlb(new ArrayBuffer(8)), /not a complete GLB/);
  assert.throws(() => checkGlb(new ArrayBuffer(64)), /valid GLB version 2/);
  assert.throws(
    () => checkGlb(glb(triangle(), { version: 1 })),
    /valid GLB version 2/,
  );
  assert.throws(
    () => checkGlb(glb(triangle(), { lengthOffset: 4000 })),
    /invalid JSON chunk/,
  );
  assert.throws(() => checkGlb(glb([1, 2])), /scene is invalid/);
});

test("checkGlb names external buffers and images as unsupported", () => {
  assert.throws(
    () =>
      checkGlb(
        glb(triangle({ buffers: [{ byteLength: 36, uri: "scene.bin" }] })),
      ),
    /self-contained GLB/,
  );
  assert.throws(
    () =>
      checkGlb(
        glb(triangle({ images: [{ uri: "https://example.com/a.png" }] })),
      ),
    /self-contained GLB/,
  );
});

test("loadLocalGlb refuses other extensions and oversized files before reading", async () => {
  await assert.rejects(
    loadLocalGlb(file(glb(triangle()), "thing.gltf")),
    /Choose a \.glb file/,
  );
  const big = file(glb(triangle()));
  Object.defineProperty(big, "size", { value: MAX_GLB_BYTES + 1 });
  await assert.rejects(loadLocalGlb(big), /smaller than 80 MB/);
});

test("loadLocalGlb loads the mesh, its morph names and a native fit", async () => {
  const imported = await loadLocalGlb(
    file(glb(triangle({}, [{ mesh: 0, name: "tri" }], true)), "Doll.GLB"),
  );
  assert.equal(imported.name, "Doll.GLB");
  assert.equal(imported.key, "imported:Doll.GLB");
  assert.equal(imported.meshes.length, 1);
  assert.equal(imported.triangles, 1);
  assert.equal(imported.skinned, false);
  assert.deepEqual(imported.morphs.sort(), ["blink", "smile"]);
  assert.equal(imported.meshes[0]?.frustumCulled, false);
});

test("loadLocalGlb fits a plain mesh: 1 m wide scales to 0.35 m, floor offset is half its height", async () => {
  const imported = await loadLocalGlb(file(glb(triangle())));
  assert.deepEqual(imported.morphs, []);
  assert.ok(Math.abs(imported.fit.scale - 0.35) < 1e-6);
  assert.ok(Math.abs(imported.fit.floorOffset - 0.35) < 1e-6);
  assert.ok(Math.abs(imported.fit.center.y - 1) < 1e-6);
});

test("loadLocalGlb drops cameras and lights the file carries", async () => {
  const json = triangle(
    {
      cameras: [{ type: "perspective", perspective: { yfov: 1, znear: 0.1 } }],
      extensionsUsed: ["KHR_lights_punctual"],
      extensions: { KHR_lights_punctual: { lights: [{ type: "point" }] } },
    },
    [
      { mesh: 0 },
      { camera: 0 },
      { extensions: { KHR_lights_punctual: { light: 0 } } },
    ],
  );
  const imported = await loadLocalGlb(file(glb(json)));
  let extras = 0;
  imported.scene.traverse((o) => {
    if (o instanceof THREE.Camera || o instanceof THREE.Light) extras++;
  });
  assert.equal(extras, 0);
  assert.equal(imported.meshes.length, 1);
});

test("a GLB with no meshes is refused", async () => {
  const json = {
    ...triangle({}, [{ name: "empty" }]),
    meshes: undefined,
    accessors: undefined,
    bufferViews: undefined,
  };
  await assert.rejects(loadLocalGlb(file(glb(json))), /no visible meshes/);
});

test("disposeImported releases geometry, materials, textures and skeletons once", () => {
  const events: string[] = [];
  const geometry = new THREE.BoxGeometry();
  geometry.dispose = () => events.push("geometry");
  const texture = new THREE.Texture();
  texture.dispose = () => events.push("texture");
  const a = new THREE.MeshStandardMaterial({ map: texture });
  a.dispose = () => events.push("a");
  const b = new THREE.MeshBasicMaterial();
  b.dispose = () => events.push("b");
  const scene = new THREE.Group();
  // two meshes share the geometry and one material
  scene.add(new THREE.Mesh(geometry, a), new THREE.Mesh(geometry, [a, b]));
  const bone = new THREE.Bone();
  const skeleton = new THREE.Skeleton([bone]);
  skeleton.dispose = () => events.push("skeleton");
  const skinned = new THREE.SkinnedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(),
  );
  skinned.add(bone);
  skinned.bind(skeleton);
  scene.add(skinned);
  disposeImported(scene);
  assert.equal(events.filter((e) => e === "geometry").length, 1);
  assert.equal(events.filter((e) => e === "a").length, 1);
  assert.equal(events.filter((e) => e === "texture").length, 1);
  assert.ok(events.includes("b") && events.includes("skeleton"));
});

test("nativeFit sizes by width and handles skinned and empty scenes", () => {
  const empty = nativeFit(new THREE.Group());
  assert.ok(empty.scale > 0);
  const scene = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 2));
  mesh.position.set(3, 0, 0);
  scene.add(mesh);
  const fit = nativeFit(scene);
  assert.ok(Math.abs(fit.scale - 0.175) < 1e-6);
  assert.ok(Math.abs(fit.center.x - 3) < 1e-6);
  assert.ok(Math.abs(fit.floorOffset - (4 * 0.175) / 2) < 1e-6);
  // every vertex follows the one bone
  const box = new THREE.BoxGeometry(1, 1, 1);
  const vertexCount = box.getAttribute("position").count;
  box.setAttribute(
    "skinIndex",
    new THREE.Uint16BufferAttribute(new Uint16Array(vertexCount * 4), 4),
  );
  box.setAttribute(
    "skinWeight",
    new THREE.Float32BufferAttribute(
      Array.from({ length: vertexCount * 4 }, (_, i) => (i % 4 === 0 ? 1 : 0)),
      4,
    ),
  );
  const skinned = new THREE.SkinnedMesh(box, new THREE.MeshBasicMaterial());
  const bone = new THREE.Bone();
  skinned.add(bone);
  skinned.bind(new THREE.Skeleton([bone]));
  const holder = new THREE.Group();
  holder.add(skinned);
  assert.ok(Math.abs(nativeFit(holder).scale - 0.35) < 1e-3);
  // a scene under a parent fits in the parent's space
  const parent = new THREE.Group();
  parent.position.set(10, 0, 0);
  parent.add(holder);
  assert.ok(Math.abs(nativeFit(holder).center.x) < 1e-6);
});
