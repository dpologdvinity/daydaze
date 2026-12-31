// Tests for realFacade.ts: every building in the plan builds a facade whose
// quads are finite, in the known material groups, and whose chunks merge.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILDINGS } from "../../../game/city/layout.ts";
import { facingOf } from "../../../game/city/street/dressing.ts";
import {
  buildingGeometry,
  chunkGeometry,
  chunkKey,
  corniceSpots,
  doorLeaf,
  doorSpots,
  facesOf,
  GROUPS,
  recipeOf,
  roofSpots,
  shopPhotoCell,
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

test("shop-front glass shows many photographed interiors, varied bay to bay", () => {
  const glass = GROUPS.indexOf("glass");
  const photos = new Set<number>();
  let multiBay = 0;
  for (const b of BUILDINGS) {
    const geometry = buildingGeometry(b);
    const color = geometry.getAttribute("color");
    const index = geometry.getIndex();
    // the atlas cell RealBuildings reads back from a shop pane's blue
    const cells = new Set<number>();
    for (const g of geometry.groups) {
      if (g.materialIndex !== glass || !index) continue;
      for (let k = g.start; k < g.start + g.count; k++) {
        const v = index.getX(k);
        // shop glass is fully lit (red 1)
        if (color.getX(v) > 0.95) {
          const scaled = color.getZ(v) ** (1 / 2.2) * 10.2;
          // the shader reads the cell back by floor(); blue must sit mid-bucket
          // so per-pixel interpolation error cannot flip it (speckled glass)
          const frac = scaled - Math.floor(scaled);
          assert.ok(
            frac > 0.1 && frac < 0.9,
            `blue is not mid-bucket (${frac})`,
          );
          cells.add(Math.min(9, Math.floor(scaled)));
        }
      }
    }
    for (const c of cells) photos.add(c);
    // a storefront with several bays on one face must not repeat one photo
    if (cells.size > 0) multiBay += cells.size > 1 ? 1 : 0;
    geometry.dispose();
  }
  assert.equal(photos.size, 10, `only cells ${[...photos]} used`);
  assert.ok(multiBay > 10, `only ${multiBay} storefronts vary their photos`);
});

test("neighboring shop bays never share a photo cell", () => {
  for (let base = 0; base < 1; base += 0.05) {
    const seen = new Set<number>();
    for (let bay = 0; bay < 10; bay++) {
      const cell = shopPhotoCell(base, bay);
      assert.ok(cell >= 0 && cell <= 9 && Number.isInteger(cell));
      assert.notEqual(cell, shopPhotoCell(base, bay + 1));
      seen.add(cell);
    }
    assert.equal(seen.size, 10, "ten bays cover all ten photos");
  }
});

test("facesOf marks the face facingOf turns toward as the front (#1861)", () => {
  let turned = 0;
  for (const b of BUILDINGS) {
    const { yaw, front } = facingOf(b);
    const faces = facesOf(b);
    const fronts = faces.filter((f) => f.front);
    assert.equal(fronts.length, 1, `${b.id ?? "building"} has one front`);
    const n = fronts[0].n;
    // yaw 0: north or south by out1; +90 deg: east; -90 deg: west
    const want = yaw === 0 ? [0, front.out1] : [yaw > 0 ? 1 : -1, 0];
    assert.deepEqual([n.x, n.z], want, `${b.id ?? "building"} front normal`);
    if (yaw !== 0) turned++;
  }
  assert.ok(turned > 0, "the plan has east/west fronts to check");
});
test("doorLeaf keeps the door pair inside its bay (#1862)", () => {
  // a wide bay keeps the 2 m pair with wall glass each side
  const wide = doorLeaf(0, 4);
  assert.equal(wide.half, 1);
  assert.equal(wide.sides, true);
  // a 1.5 m tower bay: the leaf fills it, with no inverted side quads
  const tower = doorLeaf(0, 1.38);
  assert.ok(tower.half <= 0.69 + 1e-9);
  assert.equal(tower.sides, false);
  assert.ok(tower.inner >= 0 && tower.inner < tower.half);
  // the side glass width is never negative for any bay width
  for (let w = 0.2; w < 5; w += 0.1) {
    const { half, sides } = doorLeaf(0, w);
    assert.ok(half * 2 <= w + 1e-9, `leaf fits a ${w} m bay`);
    if (sides) assert.ok(w / 2 - half > 0);
  }
});
