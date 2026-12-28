// The far stand-in meshes (farStandIn.ts): one mesh per 320 m sector for
// frustum culling, with near facade chunks swapped out of each sector's index.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import type { Building } from "../../../game/city/layout.ts";
import { BUILDINGS } from "../../../game/city/layout.ts";
import { standInSectorCount } from "../../../game/city/crowd/standIn.ts";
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

function sectorMeshes(group: THREE.Group): THREE.Mesh[] {
  return group.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh);
}

test("hiding a chunk drops its triangles from its sector and hides empty sectors", () => {
  const s = createFarStandIn(
    new Map([
      ["0,0", [at(0)]],
      ["1,0", [at(100)]],
      ["5,0", [at(320)]],
    ]),
  );
  const totalDraw = () =>
    sectorMeshes(s.group).reduce(
      (n, m) => n + (m.visible ? m.geometry.drawRange.count : 0),
      0,
    );
  const sector0 = sectorMeshes(s.group).find((m) => m.name.endsWith(" 0,0"));
  const sector1 = sectorMeshes(s.group).find((m) => m.name.endsWith(" 1,0"));
  assert.ok(sector0 && sector1);

  s.hideChunks(new Set());
  assert.equal(totalDraw(), 90);
  assert.equal(sector0.visible, true);
  assert.equal(sector1.visible, true);

  s.hideChunks(new Set(["0,0"]));
  assert.equal(totalDraw(), 60);
  assert.equal(sector0.geometry.drawRange.count, 30);
  const ids0 = Array.from(
    (sector0.geometry.getIndex()?.array ?? []).slice(0, 30),
  );
  // what is left in sector 0,0 is the second building: vertices 20..39
  assert.ok(ids0.every((i) => i >= 20 && i < 40));

  s.hideChunks(new Set(["0,0", "1,0"]));
  assert.equal(sector0.visible, false);
  assert.equal(sector1.visible, true);
  assert.equal(totalDraw(), 30);

  s.hideChunks(new Set());
  assert.equal(sector0.visible, true);
  assert.equal(totalDraw(), 90);
  s.dispose();
});

test("daytime uses vertex colors and dims with sun; night swaps to the lit tile", () => {
  const s = createFarStandIn(new Map([["0,0", [at(0)]]]));
  const dayMap = s.material.map;
  assert.equal(s.material.vertexColors, true);
  s.setLight(1, 0);
  assert.equal(s.material.map, dayMap);
  assert.ok(Math.abs(s.material.color.r - 1) < 1e-6);
  s.setLight(0, 0);
  assert.ok(s.material.color.r < 0.4);
  s.setLight(0, 1);
  assert.notEqual(s.material.map, dayMap);
  assert.equal(s.material.vertexColors, false);
  s.setLight(1, 0);
  assert.equal(s.material.map, dayMap);
  assert.equal(s.material.vertexColors, true);
  s.dispose();
});

test("each sector mesh has a color per vertex and matches standInSectorCount", () => {
  const s = createFarStandIn(
    new Map([
      ["0,0", [at(0)]],
      ["5,0", [at(320)]],
    ]),
  );
  assert.equal(
    sectorMeshes(s.group).length,
    standInSectorCount([at(0), at(320)]),
  );
  for (const mesh of sectorMeshes(s.group)) {
    const colors = mesh.geometry.getAttribute("color");
    assert.equal(colors.count, mesh.geometry.getAttribute("position").count);
  }
  s.dispose();
});

test("every building in the city has a wall color in range", () => {
  const c = new THREE.Color();
  for (const b of BUILDINGS) {
    standInColor(b, c);
    for (const v of [c.r, c.g, c.b]) assert.ok(v >= 0 && v <= 1, b.id);
  }
});
