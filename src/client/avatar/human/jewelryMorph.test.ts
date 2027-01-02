// A clothing-fit morph is baked per piece before the renderer merges buckets.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BufferGeometry, Float32BufferAttribute, SkinnedMesh } from "three";
import { applyJewelryFit } from "./jewelryMorph.ts";

function fixture() {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute([0, 1, 2], 3));
  g.setAttribute("normal", new Float32BufferAttribute([0, 1, 0], 3));
  const a = new Float32BufferAttribute([0.1, 0, 0], 3);
  a.name = "over_top";
  const b = new Float32BufferAttribute([0, 0.2, 0], 3);
  b.name = "body";
  g.morphAttributes.position = [a, b];
  g.morphTargetsRelative = true;
  return new SkinnedMesh(g);
}

test("bakes the selected relative shape without modifying cached source or body morphs", () => {
  const source = fixture();
  const mesh = source.clone();
  applyJewelryFit(mesh, "over_top");
  assert.notEqual(mesh.geometry, source.geometry);
  assert.ok(
    Math.abs(mesh.geometry.getAttribute("position").getX(0) - 0.1) < 1e-6,
  );
  assert.equal(source.geometry.getAttribute("position").getX(0), 0);
  assert.equal(
    mesh.geometry.morphAttributes.position?.[1]?.getY(0),
    source.geometry.morphAttributes.position?.[1]?.getY(0),
  );
  assert.equal(mesh.morphTargetInfluences?.[0], 0);
  assert.equal(mesh.userData.ownGeometry, true);
});

test("missing or unselected fit leaves cached geometry shared", () => {
  const mesh = fixture();
  const source = mesh.geometry;
  applyJewelryFit(mesh, null);
  applyJewelryFit(mesh, "over_outer");
  assert.equal(mesh.geometry, source);
});

test("a bulky garment scales the fit without changing source geometry", () => {
  const mesh = fixture();
  const source = mesh.geometry;
  applyJewelryFit(mesh, "over_top", 3);
  assert.ok(
    Math.abs(mesh.geometry.getAttribute("position").getX(0) - 0.3) < 1e-6,
  );
  assert.equal(source.getAttribute("position").getX(0), 0);
});

test("a collar drop moves all base positions downward without altering normals or sliders", () => {
  const mesh = fixture();
  const source = mesh.geometry;
  applyJewelryFit(mesh, "over_top", 1, -0.012);
  assert.ok(
    Math.abs(mesh.geometry.getAttribute("position").getY(0) - 0.988) < 1e-6,
  );
  assert.equal(mesh.geometry.getAttribute("normal").getY(0), 1);
  assert.equal(source.getAttribute("position").getY(0), 1);
  assert.equal(
    mesh.geometry.morphAttributes.position?.[1]?.getY(0),
    source.morphAttributes.position?.[1]?.getY(0),
  );
});
