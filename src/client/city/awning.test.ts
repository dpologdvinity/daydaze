// The awning shape: a sloped sheet with a valance and two side panels, whose
// texture coordinates read in meters once baked.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { awningGeometry } from "./awning.ts";
import { bakeShapes } from "./bake.ts";

test("the sheet falls about 25 degrees to a front edge with a short valance", () => {
  const g = awningGeometry();
  const pos = g.getAttribute("position");
  assert.ok(pos instanceof THREE.BufferAttribute);
  const box = new THREE.Box3().setFromBufferAttribute(pos);
  // unit width across and unit depth out from the wall edge at y 0
  assert.equal(box.min.x, -0.5);
  assert.equal(box.max.x, 0.5);
  assert.equal(box.min.z, 0);
  assert.equal(box.max.z, 1);
  assert.equal(box.max.y, 0);
  // the sheet's front edge is the second corner; its drop over 1 m out is the slope
  const drop = -pos.getY(1);
  assert.ok(Math.abs(Math.atan(drop) - (25 * Math.PI) / 180) < 1e-6);
  // the valance hangs about 0.18 of the depth below it
  assert.ok(Math.abs(-box.min.y - drop - 0.18) < 1e-6);
});

test("every face has a unit normal and the sheet faces up and out", () => {
  const g = awningGeometry();
  const nor = g.getAttribute("normal");
  for (let i = 0; i < nor.count; i++)
    assert.ok(
      Math.abs(new THREE.Vector3().fromBufferAttribute(nor, i).length() - 1) <
        1e-6,
    );
  assert.ok(nor.getY(0) > 0 && nor.getZ(0) > 0);
  // the valance faces straight out, the side panels sideways
  assert.deepEqual([nor.getX(4), nor.getY(4), nor.getZ(4)], [0, 0, 1]);
  assert.equal(nor.getX(8), 1);
  assert.equal(nor.getX(12), -1);
});

test("a baked awning's uv runs in meters across and down its slope", () => {
  const g = awningGeometry();
  const baked = bakeShapes(new THREE.BufferGeometry(), g, 1, (_i, m) =>
    // 4 m wide, 2 m deep (sy = sz = depth)
    m.makeScale(4, 2, 2),
  );
  const uv = baked.getAttribute("uv");
  // the sheet's front-left corner: half the width left of center, a slope's length down
  assert.equal(uv.getX(1), -2);
  assert.ok(Math.abs(uv.getY(1) - 2 / Math.cos((25 * Math.PI) / 180)) < 1e-6);
});
