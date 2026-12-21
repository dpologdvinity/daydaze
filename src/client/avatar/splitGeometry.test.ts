// Splitting a mesh into loose pieces or body regions keeps every triangle once.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { isSplitMode } from "./appearanceSettings.ts";
import { MAX_PIECES, regionOfBone, splitGeometry } from "./splitGeometry.ts";

/** `count` unit quads far apart (each its own island), 2 triangles and 4 vertices apiece. */
function quads(count: number, skin = false): THREE.BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  const skinIndex: number[] = [];
  const skinWeight: number[] = [];
  const uv: number[] = [];
  for (let q = 0; q < count; q++) {
    const x = q * 5;
    position.push(x, 0, 0, x + 1, 0, 0, x + 1, 1, 0, x, 1, 0);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    const b = q * 4;
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
    // quad 0 follows bone 0 (the head), the others bone 1 (the left arm)
    for (let v = 0; v < 4; v++) {
      skinIndex.push(q === 0 ? 0 : 1, 0, 0, 0);
      skinWeight.push(1, 0, 0, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  if (skin) {
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndex, 4));
    g.setAttribute(
      "skinWeight",
      new THREE.Float32BufferAttribute(skinWeight, 4),
    );
  }
  g.setIndex(index);
  return g;
}

const triangles = (g: THREE.BufferGeometry) => (g.index?.count ?? 0) / 3;

test("loose pieces: each island becomes a piece and no triangle is lost", () => {
  const pieces = splitGeometry(quads(3), "islands", []);
  assert.ok(pieces);
  assert.equal(pieces.length, 3);
  assert.deepEqual(
    pieces.map((p) => triangles(p.geometry)),
    [2, 2, 2],
  );
  assert.equal(pieces[0]?.geometry.getAttribute("uv")?.count, 4);
});

test("a UV seam (duplicate positions) does not cut a piece in two", () => {
  const g = quads(1);
  // a second quad sharing the first's right edge, with its own vertices
  const p = g.getAttribute("position");
  const extra = [1, 0, 0, 2, 0, 0, 2, 1, 0, 1, 1, 0];
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([...Array.from(p.array), ...extra], 3),
  );
  g.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute(new Array(16).fill(0), 2),
  );
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  assert.equal(
    splitGeometry(g, "islands", []),
    null,
    "one island is not a split",
  );
});

test("more islands than MAX_PIECES: the smallest join the last piece", () => {
  const pieces = splitGeometry(quads(MAX_PIECES + 5), "islands", []);
  assert.ok(pieces);
  assert.equal(pieces.length, MAX_PIECES);
  assert.equal(pieces.at(-1)?.label, "remaining pieces");
  const total = pieces.reduce(
    (sum, piece) => sum + triangles(piece.geometry),
    0,
  );
  assert.equal(total, (MAX_PIECES + 5) * 2);
});

test("body regions follow each vertex's strongest bone", () => {
  const pieces = splitGeometry(quads(3, true), "regions", [
    "mixamorigHead",
    "mixamorigLeftArm",
  ]);
  assert.ok(pieces);
  assert.deepEqual(
    pieces.map((p) => p.label),
    ["head & neck", "left arm"],
  );
  assert.deepEqual(
    pieces.map((p) => triangles(p.geometry)),
    [2, 4],
  );
});

test("regions need skin weights, and one material only", () => {
  assert.equal(splitGeometry(quads(2), "regions", []), null);
  const g = quads(2);
  g.addGroup(0, 6, 0);
  g.addGroup(6, 6, 1);
  assert.equal(splitGeometry(g, "islands", []), null);
});

test("morph targets are carried into each piece", () => {
  const g = quads(2);
  g.morphAttributes.position = [
    new THREE.Float32BufferAttribute(new Array(24).fill(0.5), 3),
  ];
  const pieces = splitGeometry(g, "islands", []);
  assert.ok(pieces);
  for (const piece of pieces)
    assert.equal(piece.geometry.morphAttributes.position?.[0]?.count, 4);
});

test("bone names map to regions; split modes are recognized", () => {
  assert.equal(regionOfBone("mixamorigLeftForeArm"), "Left arm");
  assert.equal(regionOfBone("mixamorigRightUpLeg"), "Right leg");
  assert.equal(regionOfBone("mixamorigSpine2"), "Torso");
  assert.equal(regionOfBone("mixamorigHips"), "Hips");
  assert.equal(regionOfBone("tail"), "Other");
  assert.equal(isSplitMode("regions"), true);
  assert.equal(isSplitMode("plane"), false);
});

test("a strip of connected quads is one piece beside a separate quad", () => {
  const position: number[] = [];
  const index: number[] = [];
  // six quads sharing edges (one island), then one far away
  for (let q = 0; q < 6; q++) {
    const x = q;
    position.push(x, 0, 0, x + 1, 0, 0, x + 1, 1, 0, x, 1, 0);
    const b = q * 4;
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  position.push(50, 0, 0, 51, 0, 0, 51, 1, 0, 50, 1, 0);
  index.push(24, 25, 26, 24, 26, 27);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  const pieces = splitGeometry(g, "islands", []);
  assert.ok(pieces);
  assert.deepEqual(
    pieces.map((p) => triangles(p.geometry)),
    [12, 2],
  );
});

test("regions read the strongest of all four bone weights, and non-indexed meshes split too", () => {
  // three triangles, no index; each follows a different one of the last slots
  const g = new THREE.BufferGeometry();
  const spots = [
    [0, 0, 0, 1, 0, 0, 0, 1, 0],
    [5, 0, 0, 6, 0, 0, 5, 1, 0],
    [9, 0, 0, 10, 0, 0, 9, 1, 0],
  ].flat();
  g.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
  const slots = [2, 3, 0];
  const skinIndex: number[] = [];
  const skinWeight: number[] = [];
  for (const slot of slots)
    for (let v = 0; v < 3; v++) {
      skinIndex.push(0, 0, 0, 0);
      skinIndex[skinIndex.length - 4 + slot] = slot;
      skinWeight.push(0, 0, 0, 0);
      skinWeight[skinWeight.length - 4 + slot] = 1;
    }
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndex, 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeight, 4));
  const pieces = splitGeometry(g, "regions", [
    "mixamorigHips",
    "mixamorigLeftArm",
    "mixamorigHead",
    "mixamorigRightLeg",
  ]);
  assert.ok(pieces);
  assert.deepEqual(
    pieces.map((p) => p.label),
    ["head & neck", "hips", "right leg"],
  );
});

test("a long chain of triangles joined newest-first is still one island", () => {
  // each triangle (a_k, b_k, b_{k-1}) hangs the previous root under a new one
  const position: number[] = [];
  const index: number[] = [];
  const steps = 10;
  for (let k = 0; k < steps; k++) position.push(k, 0, 0, k, 1, 0);
  for (let k = 1; k < steps; k++) index.push(2 * k, 2 * k + 1, 2 * (k - 1) + 1);
  index.push(0, 1, 2); // a triangle on the first vertices, joined to the chain
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  // merge the chain and one far triangle into a single geometry
  const merged = new THREE.BufferGeometry();
  const all = [...position, 90, 0, 0, 91, 0, 0, 90, 1, 0];
  merged.setAttribute("position", new THREE.Float32BufferAttribute(all, 3));
  merged.setIndex([...index, 2 * steps, 2 * steps + 1, 2 * steps + 2]);
  const pieces = splitGeometry(merged, "islands", []);
  assert.ok(pieces);
  assert.deepEqual(
    pieces.map((p) => triangles(p.geometry)),
    [steps, 1],
  );
});
