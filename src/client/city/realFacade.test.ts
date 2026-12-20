// Tests for realFacade.ts: every building in the plan builds a facade whose
// quads are finite, in the known material groups, and whose chunks merge.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILDINGS } from "../../game/city/layout.ts";
import {
  buildingGeometry,
  chunkGeometry,
  chunkKey,
  corniceSpots,
  doorSpots,
  GROUPS,
  recipeOf,
  roofSpots,
  waterTowerSpots,
  type Attachments,
} from "./realFacade.ts";

const finite = (array: ArrayLike<number>, what: string) => {
  for (let i = 0; i < array.length; i++)
    assert.ok(Number.isFinite(array[i]), `${what}[${i}] is ${array[i]}`);
};

test("every building has a recipe and builds finite geometry in the known groups", () => {
  assert.ok(BUILDINGS.length > 100);
  for (const b of BUILDINGS) {
    const recipe = recipeOf(b);
    assert.ok(recipe.cornice >= 0, `${b.id ?? "building"} cornice`);
    const out: Attachments = { ac: [], escape: [] };
    const geometry = buildingGeometry(b, out);
    const position = geometry.getAttribute("position");
    assert.ok(position.count > 0, `${b.id ?? "building"} has no vertices`);
    finite(position.array, "position");
    finite(geometry.getAttribute("uv").array, "uv");
    finite(geometry.getAttribute("aTex").array, "aTex");
    for (const g of geometry.groups) {
      assert.ok(typeof g.materialIndex === "number");
      assert.ok(g.materialIndex >= 0 && g.materialIndex < GROUPS.length);
    }
    for (const a of [...out.ac, ...out.escape])
      finite([a.x, a.y, a.z, a.yaw], "attachment");
    geometry.dispose();
  }
});

test("a chunk merges its buildings into one indexed geometry with one group per material", () => {
  const byChunk = new Map<string, typeof BUILDINGS>();
  for (const b of BUILDINGS) {
    const key = chunkKey(b);
    byChunk.set(key, [...(byChunk.get(key) ?? []), b]);
  }
  const [key, list] = [...byChunk.entries()].sort(
    (p, q) => q[1].length - p[1].length,
  )[0] ?? ["", []];
  assert.ok(list.length > 1, `chunk ${key} has ${list.length} buildings`);
  const hang: Attachments = { ac: [], escape: [] };
  const merged = chunkGeometry(list, hang);
  const index = merged.getIndex();
  assert.ok(index && index.count > 0);
  finite(merged.getAttribute("position").array, "position");
  assert.ok(merged.groups.length <= GROUPS.length);
  const indices = new Set(merged.groups.map((g) => g.materialIndex));
  assert.equal(indices.size, merged.groups.length, "one group per material");
  merged.dispose();
});

test("the trim spots stand on real buildings with finite positions", () => {
  const spots = [
    ...corniceSpots(),
    ...doorSpots().entry,
    ...doorSpots().stoop,
    ...roofSpots().hvac,
    ...roofSpots().dishes,
    ...waterTowerSpots(),
  ];
  assert.ok(spots.length > 0);
  for (const s of spots) finite([s.x, s.y, s.z, s.yaw], "spot");
});

test("shop-front glass names many different photographed interiors", () => {
  const glass = GROUPS.indexOf("glass");
  const photos = new Set<number>();
  for (const b of BUILDINGS) {
    const geometry = buildingGeometry(b);
    const color = geometry.getAttribute("color");
    const index = geometry.getIndex();
    for (const g of geometry.groups) {
      if (g.materialIndex !== glass || !index) continue;
      for (let k = g.start; k < g.start + g.count; k++) {
        const v = index.getX(k);
        // shop glass is fully lit (red 1); its blue picks the photo
        if (color.getX(v) > 0.95) photos.add(Math.round(color.getZ(v) * 255));
      }
    }
    geometry.dispose();
  }
  assert.ok(photos.size >= 10, `only ${photos.size} shop photo keys`);
});
