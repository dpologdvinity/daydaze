// Tests for scripts/pruneMorphs.ts: dropping unused GLB morph targets.
import assert from "node:assert/strict";
import { test } from "node:test";
import { pruneMorphs, readGlb, writeGlb } from "./pruneMorphs.ts";

/** A one-mesh GLB whose targets move by the given extents, in meters. */
function glbWith(extents: number[], names?: string[]) {
  const target = (_: number, i: number) => ({ POSITION: i, NORMAL: i });
  const json = {
    asset: { version: "2.0" },
    accessors: extents.map((e) => ({
      count: 3,
      type: "VEC3",
      componentType: 5126,
      min: [-e, 0, 0],
      max: [e / 2, 0, 0],
    })),
    meshes: [
      {
        weights: extents.map(() => 0),
        extras: { targetNames: names ?? extents.map((_, i) => `k${i}`) },
        primitives: [0, 1].map(() => ({
          attributes: {},
          targets: extents.map(target),
        })),
      },
    ],
  };
  return writeGlb(json, new Uint8Array([1, 2, 3, 4]));
}

test("drops the morph targets that move no vertex, keeps the rest", () => {
  const { glb, dropped } = pruneMorphs(glbWith([0, 0.006, 0, 0.00001, 0.02]));
  assert.equal(dropped, 3);
  const { json } = readGlb(glb);
  const mesh = json.meshes[0];
  assert.deepEqual(mesh.extras?.targetNames, ["k1", "k4"]);
  assert.deepEqual(mesh.weights, [0, 0]);
  for (const p of mesh.primitives)
    assert.deepEqual(
      p.targets?.map((t) => t.POSITION),
      [1, 4],
    );
});

test("a mesh left with no targets loses its targets and weights", () => {
  const { glb } = pruneMorphs(glbWith([0, 0]));
  const mesh = readGlb(glb).json.meshes[0];
  assert.equal(mesh.weights, undefined);
  assert.equal(mesh.extras?.targetNames, undefined);
  for (const p of mesh.primitives) assert.equal(p.targets, undefined);
});

test("the binary chunk passes through untouched", () => {
  const { bin } = readGlb(pruneMorphs(glbWith([0, 0.01])).glb);
  assert.deepEqual([...bin], [1, 2, 3, 4]);
});

test("tuck keys (skin sinking under clothes) lose their normals; others keep them", () => {
  const json = readGlb(glbWith([0.01, 0.01])).json;
  const mesh = json.meshes[0];
  if (mesh?.extras) mesh.extras.targetNames = ["tuck_jeans", "smile"];
  const { glb } = pruneMorphs(writeGlb(json, new Uint8Array([1, 2, 3, 4])));
  for (const p of readGlb(glb).json.meshes[0]?.primitives ?? []) {
    assert.equal(p.targets?.[0]?.NORMAL, undefined);
    assert.equal(p.targets?.[1]?.NORMAL, 1);
  }
});

test("hair also drops targets under 2.5 mm, face-feature keys and all target normals", () => {
  const json = readGlb(glbWith([0.02, 0.001, 0.02])).json;
  const mesh = json.meshes[0];
  mesh.extras = { targetNames: ["face_round", "jaw", "blink"] };
  const out = readGlb(pruneMorphs(writeGlb(json, new Uint8Array(4)), true).glb);
  const kept = out.json.meshes[0];
  assert.deepEqual(kept.extras?.targetNames, ["face_round"]);
  for (const p of kept.primitives)
    assert.equal(p.targets?.[0]?.NORMAL, undefined);
});

test("still garment tuck and cover keys are kept without their normals", () => {
  const { glb, dropped } = pruneMorphs(
    glbWith([0, 0, 0, 0.02], ["k0", "tuck_waistcoat", "cover_jeans", "k3"]),
  );
  assert.equal(dropped, 1);
  const { json } = readGlb(glb);
  const mesh = json.meshes[0];
  assert.deepEqual(mesh.extras?.targetNames, [
    "tuck_waistcoat",
    "cover_jeans",
    "k3",
  ]);
  for (const p of mesh.primitives) {
    assert.equal(p.targets?.[0]?.NORMAL, undefined);
    assert.equal(p.targets?.[1]?.NORMAL, undefined);
    assert.equal(p.targets?.[2]?.NORMAL, 3);
  }
});

/** A GLB header plus one chunk; `type` is the chunk's four-byte tag. */
function rawGlb(magic: number, type: number, body: string): Uint8Array {
  const text = new TextEncoder().encode(body);
  const out = new Uint8Array(20 + text.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, magic, true);
  view.setUint32(12, text.length, true);
  view.setUint32(16, type, true);
  out.set(text, 20);
  return out;
}

test("readGlb rejects a file that is not a GLB, or has no JSON chunk first", () => {
  assert.throws(() => readGlb(rawGlb(0, 0x4e4f534a, "{}")), /Not a GLB/);
  assert.throws(
    () => readGlb(rawGlb(0x46546c67, 0x004e4942, "{}")),
    /no JSON chunk/,
  );
});

test("readGlb rejects a document without accessors and meshes", () => {
  for (const body of ['{"meshes":[]}', '{"accessors":[]}', "{}", "[]", "null"])
    assert.throws(
      () => readGlb(rawGlb(0x46546c67, 0x4e4f534a, body)),
      /no accessors or meshes/,
    );
});

test("readGlb returns an empty binary when there is no second chunk", () => {
  const { bin } = readGlb(
    rawGlb(0x46546c67, 0x4e4f534a, '{"accessors":[],"meshes":[]}'),
  );
  assert.equal(bin.length, 0);
});

test("readGlb rejects a second chunk that is not binary", () => {
  const first = rawGlb(0x46546c67, 0x4e4f534a, '{"accessors":[],"meshes":[]}');
  const out = new Uint8Array(first.length + 12);
  out.set(first);
  new DataView(out.buffer).setUint32(first.length + 4, 0x1234, true);
  assert.throws(() => readGlb(out), /not binary/);
});

test("writeGlb pads JSON and omits the binary chunk when empty", () => {
  const glb = writeGlb({ accessors: [], meshes: [] }, new Uint8Array());
  assert.equal(glb.length % 4, 0);
  assert.equal(readGlb(glb).bin.length, 0);
});

test("targets without bounds or a POSITION accessor are handled", () => {
  const targets: Record<string, number>[] = [{ POSITION: 0 }, { NORMAL: 0 }];
  const json = {
    asset: { version: "2.0" },
    accessors: [{ count: 3, type: "VEC3", componentType: 5126 }],
    meshes: [
      {
        primitives: [{ attributes: {}, targets }],
      },
      { primitives: [{ attributes: {} }] },
    ],
  };
  const { glb, dropped } = pruneMorphs(
    writeGlb(json, new Uint8Array([1, 2, 3, 4])),
  );
  // no min/max: kept (cannot prove still); no POSITION: dropped
  assert.equal(dropped, 1);
  const mesh = readGlb(glb).json.meshes[0];
  assert.equal(mesh?.primitives[0]?.targets?.length, 1);
});

test("bare drops every target, weights and names with them", () => {
  const { glb, dropped } = pruneMorphs(glbWith([0.02, 0.03]), false, true);
  assert.equal(dropped, 2);
  const mesh = readGlb(glb).json.meshes[0];
  assert.equal(mesh?.weights, undefined);
  assert.equal(mesh?.extras?.targetNames, undefined);
});
