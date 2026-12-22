// Appearance edits validate untrusted settings and leave cached assets intact.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import {
  cleanAppearance,
  defaultPartEdit,
  type Triple,
} from "./appearanceSettings.ts";
import { isMesh } from "../world/guards.ts";
import { AppearanceEdits } from "./appearanceEdits.ts";

test("appearance settings reject invalid values and prototype keys", () => {
  assert.equal(
    cleanAppearance({ version: 1, parts: {}, bones: {} })?.version,
    1,
  );
  const part = defaultPartEdit();
  for (const scale of [
    [0, 1, 1],
    [NaN, 1, 1],
    [100, 1, 1],
  ])
    assert.equal(
      cleanAppearance({
        version: 1,
        parts: { hair: { ...part, scale } },
        bones: {},
      }),
      null,
    );
  assert.equal(
    cleanAppearance(
      JSON.parse('{"version":1,"parts":{"__proto__":{}},"bones":{}}'),
    ),
    null,
  );
  assert.equal(
    cleanAppearance({ version: 1, parts: {}, bones: { bad: [1, 1, 1] } }),
    null,
  );
});

test("appearance edits move geometry around its center and restore originals", () => {
  const geometry = new THREE.BoxGeometry(2, 2, 2);
  const material = new THREE.MeshStandardMaterial({ color: "#ffffff" });
  const mesh = new THREE.Mesh(geometry, material);
  const edits = new AppearanceEdits();
  edits.register("hair:test", [mesh]);
  edits.update({
    version: 1,
    bones: {},
    parts: {
      "hair:test": {
        ...defaultPartEdit(),
        position: [1, 2, 3],
        scale: [2, 1, 1],
        color: "#ff0000",
        opacity: 0.25,
      },
    },
  });
  assert.notEqual(mesh.geometry, geometry);
  mesh.geometry.computeBoundingBox();
  assert.equal(mesh.geometry.boundingBox?.max.x, 3);
  assert.equal(mesh.geometry.boundingBox?.min.y, 1);
  assert.equal(material.color.getHexString(), "ffffff");
  assert.ok(mesh.material instanceof THREE.MeshStandardMaterial);
  assert.equal(mesh.material.opacity, 0.25);
  assert.equal(mesh.material.color.getHexString(), "ff0000");
  edits.update({ version: 1, parts: {}, bones: {} });
  assert.equal(mesh.geometry, geometry);
  assert.equal(mesh.material, material);
  edits.dispose();
});

test("late parts receive current edits; removal restores without touching another part", () => {
  const edits = new AppearanceEdits();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial(),
  );
  edits.update({
    version: 1,
    bones: {},
    parts: {
      shoes: { ...defaultPartEdit(), visible: false },
      hair: { ...defaultPartEdit(), visible: false },
    },
  });
  const sibling = new THREE.Mesh(
    new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial(),
  );
  edits.register("hair", [sibling]);
  edits.register("shoes", [mesh]);
  assert.equal(mesh.visible, false);
  edits.register("shoes", null);
  assert.equal(mesh.visible, true);
  assert.equal(sibling.visible, false);
  edits.dispose();
});

test("quantized GLB positions remain editable beyond their original range", () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Int16BufferAttribute(
      [-32767, 0, 0, 32767, 0, 0, 0, 32767, 0],
      3,
      true,
    ),
  );
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
  const edits = new AppearanceEdits();
  edits.register("hair:quantized", [mesh]);
  edits.update({
    version: 1,
    bones: {},
    parts: { "hair:quantized": { ...defaultPartEdit(), position: [3, 0, 0] } },
  });
  assert.equal(mesh.geometry.getAttribute("position").getX(1), 4);
  assert.equal(geometry.getAttribute("position").getX(1), 1);
  edits.dispose();
});

test("edited materials follow delayed face maps while preserving their overrides", () => {
  const source = new THREE.MeshStandardMaterial({ color: "#ffffff" });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), source);
  const edits = new AppearanceEdits();
  edits.register("body:feminine", [mesh]);
  edits.update({
    version: 1,
    bones: {},
    parts: {
      "body:feminine": { ...defaultPartEdit(), color: "#ff0000", opacity: 0.6 },
    },
  });
  const face = new THREE.Texture();
  source.map = face;
  edits.synchronize();
  assert.ok(mesh.material instanceof THREE.MeshStandardMaterial);
  assert.equal(mesh.material.map, face);
  assert.equal(mesh.material.color.getHexString(), "ff0000");
  assert.equal(mesh.material.opacity, 0.6);
  edits.dispose();
});

test("material edits preserve LOD visibility while explicit hiding survives a LOD update", () => {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial(),
  );
  mesh.visible = false;
  const edits = new AppearanceEdits();
  edits.register("body:feminine", [mesh]);
  const part = { ...defaultPartEdit(), opacity: 0.5 };
  edits.update({ version: 1, bones: {}, parts: { "body:feminine": part } });
  mesh.visible = true;
  edits.synchronize();
  assert.equal(mesh.visible, true);
  edits.update({
    version: 1,
    bones: {},
    parts: { "body:feminine": { ...part, visible: false } },
  });
  mesh.visible = true;
  edits.synchronize();
  assert.equal(mesh.visible, false);
  edits.dispose();
});

test("unused art edits and material-only edits leave geometry unallocated", () => {
  const geometry = new THREE.BoxGeometry();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
  const edits = new AppearanceEdits();
  edits.register("body:feminine", [mesh]);
  assert.equal(geometry.boundingBox, null);
  edits.update({
    version: 1,
    bones: {},
    parts: { "body:feminine": { ...defaultPartEdit(), opacity: 0.7 } },
  });
  assert.equal(mesh.geometry, geometry);
  edits.dispose();
});

test("whole-piece sizing respects mesh transforms and relative morph deltas", () => {
  const group = new THREE.Group();
  const left = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
  const right = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
  left.position.x = -3;
  right.position.x = 3;
  const deltas = new Float32Array(
    right.geometry.getAttribute("position").count * 3,
  );
  deltas[0] = 0.5;
  right.geometry.morphAttributes.position = [
    new THREE.BufferAttribute(deltas, 3),
  ];
  right.geometry.morphTargetsRelative = true;
  group.add(left, right);
  const edits = new AppearanceEdits();
  edits.register("hair", [left, right]);
  edits.update({
    version: 1,
    bones: {},
    parts: {
      hair: { ...defaultPartEdit(), position: [1, 0, 0], scale: [2, 1, 1] },
    },
  });
  const native = left.geometry.boundingBox;
  assert.equal(native?.min.x, -4);
  assert.equal(right.geometry.morphAttributes.position?.[0]?.getX(0), 1);
  edits.dispose();
});

/** Two quads far apart: two loose pieces. */
function twoQuads(): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 5, 0, 0, 6, 0, 0, 6, 1, 0, 5, 1, 0],
      3,
    ),
  );
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial());
  mesh.name = "Cards";
  return mesh;
}

const moved: Triple = [0, 3, 0];

test("a split mesh hides behind pieces that move on their own, and merges back", () => {
  const root = new THREE.Group();
  const mesh = twoQuads();
  root.add(mesh);
  const splitKey = "hair:test/mesh:0:Cards";
  const settings = {
    version: 1 as const,
    bones: {},
    splits: { [splitKey]: "islands" as const },
    parts: {
      // move the second piece only: its key comes from its source mesh, not its place in the list
      "hair:test/mesh:0:Cards/piece 2": {
        ...defaultPartEdit(),
        position: moved,
      },
    },
  };
  const edits = new AppearanceEdits();
  edits.update(settings);
  edits.register("hair:test", [mesh]);
  const listed = edits.list()[0]?.meshes ?? [];
  assert.deepEqual(
    listed.map((m) => m.label),
    ["Cards", "Cards · piece 1", "Cards · piece 2"],
  );
  assert.equal(listed[0]?.split, "islands");
  assert.equal(listed[1]?.piece, true);
  assert.equal(root.children.length, 3);
  edits.synchronize();
  assert.equal(mesh.visible, false);
  const one = root.children[1];
  const two = root.children[2];
  assert.ok(isMesh(one) && isMesh(two));
  assert.equal(one.visible && two.visible, true);
  two.geometry.computeBoundingBox();
  assert.equal(two.geometry.boundingBox?.min.y, 3);
  // an update keeps the original hidden behind its pieces
  edits.update(settings);
  edits.synchronize();
  assert.equal(mesh.visible, false);
  // registering again without the split merges it back
  edits.update({ version: 1, bones: {}, parts: {} });
  edits.register("hair:test", [mesh]);
  assert.equal(root.children.length, 1);
  assert.equal(mesh.visible, true);
  assert.equal(edits.list()[0]?.meshes.length, 1);
  edits.dispose();
});

test("splits are validated like the rest of the settings", () => {
  const good = cleanAppearance({
    version: 1,
    parts: {},
    bones: {},
    splits: { "hair:a/mesh:0:Hair": "regions" },
  });
  assert.deepEqual(good?.splits, { "hair:a/mesh:0:Hair": "regions" });
  assert.equal(
    "splits" in (cleanAppearance({ version: 1, parts: {}, bones: {} }) ?? {}),
    false,
  );
  for (const splits of [
    { "hair:a": "plane" },
    { __proto__x: 1 },
    "islands",
    { "": "islands" },
  ])
    assert.equal(
      cleanAppearance({ version: 1, parts: {}, bones: {}, splits }),
      null,
    );
});

test("a piece starts from its source mesh's edits, and a failed split can be told apart", () => {
  const root = new THREE.Group();
  const mesh = twoQuads();
  root.add(mesh);
  const edits = new AppearanceEdits();
  edits.update({
    version: 1,
    bones: {},
    splits: { "hair:test/mesh:0:Cards": "regions" },
    parts: {},
  });
  edits.register("hair:test", [mesh]);
  // no skin weights: regions cannot split it
  assert.equal(edits.list()[0]?.meshes[0]?.splitFailed, true);
  assert.equal(root.children.length, 1);
  assert.equal(mesh.visible, true);
  // the same mesh split into loose pieces keeps the source's own move
  edits.update({
    version: 1,
    bones: {},
    splits: { "hair:test/mesh:0:Cards": "islands" },
    parts: {
      "hair:test/mesh:0:Cards": { ...defaultPartEdit(), position: [0, 2, 0] },
    },
  });
  const piece = root.children[1];
  assert.ok(isMesh(piece));
  piece.geometry.computeBoundingBox();
  assert.equal(piece.geometry.boundingBox?.min.y, 2);
  edits.dispose();
});

test("a skinned mesh splits into skinned pieces that share its skeleton and morph targets", () => {
  const head = new THREE.Bone();
  head.name = "mixamorigHead";
  const arm = new THREE.Bone();
  arm.name = "mixamorigLeftArm";
  const geometry = twoQuads().geometry;
  geometry.setAttribute(
    "skinIndex",
    new THREE.Uint16BufferAttribute(
      [
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0,
        1, 0, 0, 0, 1, 0, 0, 0,
      ],
      4,
    ),
  );
  geometry.setAttribute(
    "skinWeight",
    new THREE.Float32BufferAttribute(new Array(8).fill([1, 0, 0, 0]).flat(), 4),
  );
  const mesh = new THREE.SkinnedMesh(
    geometry,
    new THREE.MeshStandardMaterial(),
  );
  mesh.name = "Shirt";
  mesh.add(head, arm);
  mesh.bind(new THREE.Skeleton([head, arm]));
  const root = new THREE.Group();
  root.add(mesh);
  const edits = new AppearanceEdits();
  edits.update({
    version: 1,
    bones: {},
    splits: { "clothes:shirt/mesh:0:Shirt": "regions" },
    parts: {},
  });
  edits.register("clothes:shirt", [mesh]);
  const pieces = root.children.slice(1);
  assert.deepEqual(
    pieces.map((p) => p.name),
    ["Shirt · head & neck", "Shirt · left arm"],
  );
  for (const piece of pieces) {
    assert.ok(piece instanceof THREE.SkinnedMesh);
    assert.equal(piece.skeleton, mesh.skeleton);
    assert.equal(piece.morphTargetInfluences, mesh.morphTargetInfluences);
  }
  edits.dispose();
  assert.equal(root.children.length, 1);
});
