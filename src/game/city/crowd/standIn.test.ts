// The low tier's far stand-in: plan massing boxes for buildings past the
// facade radius (standIn.ts). Winding, size and the budget it costs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import type { Building } from "../buildings/buildingTypes.ts";
import { BUILDINGS } from "../layout.ts";
import {
  FACADE_RADIUS,
  STAND_IN,
  standInBox,
  standInSectorCount,
  standInSectorFromChunk,
  standInTriangles,
} from "./standIn.ts";
import type { Vec2 } from "../../core/walk.ts";

const square = (ring: readonly Vec2[]): Building => ({
  id: "t",
  neighborhood: "downtown",
  footprint: ring,
  height: 20,
  style: "storefront",
});
const CCW: readonly Vec2[] = [
  [0, 0],
  [10, 0],
  [10, 6],
  [0, 6],
];

test("a quad building is four walls and a roof: 10 triangles, 20 vertices", () => {
  const box = standInBox(square(CCW));
  assert.equal(box.indices.length / 3, 10);
  assert.equal(box.positions.length / 3, 20);
  assert.equal(box.normals.length, box.positions.length);
  assert.equal(box.uvs.length / 2, 20);
  assert.equal(STAND_IN.trianglesPerBox, 10);
});

test("the roof sits at the building's height and the walls rise from the ground", () => {
  const { positions } = standInBox(square(CCW));
  const ys = positions.filter((_, i) => i % 3 === 1);
  assert.equal(Math.min(...ys), 0);
  assert.equal(Math.max(...ys), 20);
});

for (const [name, ring] of [
  ["counterclockwise", CCW],
  ["clockwise", [...CCW].reverse()],
] as const) {
  test(`every triangle faces the way its normal says (${name} footprint)`, () => {
    const { positions, normals, indices } = standInBox(square(ring));
    const at = (arr: readonly number[], i: number) =>
      new Vector3(arr[i * 3] ?? 0, arr[i * 3 + 1] ?? 0, arr[i * 3 + 2] ?? 0);
    for (let t = 0; t < indices.length; t += 3) {
      const [a = 0, b = 0, c = 0] = indices.slice(t, t + 3);
      const face = at(positions, b)
        .sub(at(positions, a))
        .cross(at(positions, c).sub(at(positions, a)));
      assert.ok(face.dot(at(normals, a)) > 0, `triangle ${t / 3} faces inward`);
    }
  });
}

test("wall texture coordinates run in whole bays and floors", () => {
  const { uvs } = standInBox(square(CCW));
  // the first wall is 10 m long and 20 m tall
  const us = [0, 1, 2, 3].map((i) => uvs[i * 2] ?? 0);
  const vs = [0, 1, 2, 3].map((i) => uvs[i * 2 + 1] ?? 0);
  assert.ok(Math.abs(Math.max(...us) - 10 / STAND_IN.bay) < 1e-9);
  assert.ok(Math.abs(Math.max(...vs) - 20 / STAND_IN.floor) < 1e-9);
});

test("the whole city's stand-in fits a handful of sectors and a few thousand triangles", () => {
  const sectors = standInSectorCount(BUILDINGS);
  assert.ok(sectors >= 4 && sectors <= 12, `sectors: ${sectors}`);
  assert.equal(standInSectorFromChunk("-1,5"), "-1,1");
  assert.equal(standInSectorFromChunk("4,-6"), "0,-2");
  assert.equal(standInTriangles(BUILDINGS), BUILDINGS.length * 10);
  assert.ok(standInTriangles(BUILDINGS) < 20_000);
});

test("the stand-in takes over where the low tier's facades stop", () => {
  assert.equal(FACADE_RADIUS.low, 192);
  assert.ok(FACADE_RADIUS.high > FACADE_RADIUS.low);
});
