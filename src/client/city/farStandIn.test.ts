// The far stand-in mesh (farStandIn.ts): one draw for every building, with the
// chunks whose real facades are standing taken out of the index.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import type { Building } from "../../game/city/layout.ts";
import { BUILDINGS } from "../../game/city/layout.ts";
import { createFarStandIn, standInColor } from "./farStandIn.ts";

// the window tile paints on a canvas; Node has none, so hand three a blank one
Object.assign(globalThis, {
  document: {
    createElement: () => ({ width: 0, height: 0, getContext: () => null }),
  },
});

const at = (x: number): Building => ({
  id: `t${x}`,
  neighborhood: "downtown",
  footprint: [
    [x, 0],
    [x + 8, 0],
    [x + 8, 8],
    [x, 8],
  ],
  height: 12,
  style: "storefront",
});

test("hiding a chunk drops its triangles from the draw and keeps the rest", () => {
  const s = createFarStandIn(
    new Map([
      ["0,0", [at(0)]],
      ["1,0", [at(100)]],
    ]),
  );
  const draw = () => s.mesh.geometry.drawRange.count;
  const ids = () =>
    Array.from((s.mesh.geometry.getIndex()?.array ?? []).slice(0, draw()));
  s.hideChunks(new Set());
  assert.equal(draw(), 60);
  s.hideChunks(new Set(["0,0"]));
  assert.equal(draw(), 30);
  // what is left is the second building: its vertices start after the first's
  assert.ok(ids().every((i) => i >= 20 && i < 40));
  s.hideChunks(new Set(["0,0", "1,0"]));
  assert.equal(draw(), 0);
  s.hideChunks(new Set());
  assert.equal(draw(), 60);
  s.dispose();
});

test("the stand-in is one mesh with a color per vertex", () => {
  const s = createFarStandIn(new Map([["0,0", [at(0)]]]));
  const colors = s.mesh.geometry.getAttribute("color");
  assert.equal(colors.count, s.mesh.geometry.getAttribute("position").count);
  s.dispose();
});

test("every building in the city has a wall color in range", () => {
  const c = new THREE.Color();
  for (const b of BUILDINGS) {
    standInColor(b, c);
    for (const v of [c.r, c.g, c.b]) assert.ok(v >= 0 && v <= 1, b.id);
  }
});
