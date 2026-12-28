// The imported street vendors occupy clear, walkable roadside footprints.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CITY_AREA, CITY_SURFACES, PROPS } from "../layout.ts";
import { FURNITURE } from "./dressing.ts";
import { pointInPolygon, type Vec2 } from "../../core/walk.ts";
import { STREET_PROPS } from "./meshyStreet.ts";

const models = [
  ["ny-hotdog-cart", 2.3, 1.6, 5, "hotdog-cart"],
  ["sketchfab-food-truck", 5.35, 2.4, 1, "food-truck"],
  ["panipuri-cart", 4.4, 2.1, 2, null],
  ["avika-grill", 3.4, 1.3, 3, "vendor-table"],
  ["hotdog-van", 2.6, 4.7, 3, "food-truck"],
  ["icecream-van", 2, 4.3, 3, "food-truck"],
  ["kokorec-cart", 1.85, 1.45, 3, null],
  ["vietnam-drinks-cart", 1.55, 0.8, 3, null],
  ["simit-cart", 0.8, 1.5, 3, null],
  ["coffee-cart", 1.25, 3.3, 3, null],
  ["popcorn-vendor", 0.95, 0.7, 3, null],
  ["menu-board-1-a", 0.45, 0.35, 3, null],
  ["menu-board-1-b", 0.45, 0.35, 2, null],
  ["menu-board-2-a", 0.45, 0.35, 2, null],
  ["menu-board-2-b", 0.45, 0.35, 2, null],
  ["vendor-stool", 0.35, 0.35, 6, null],
  ["vendor-cooler", 0.42, 0.59, 4, null],
  ["vendor-produce-crate", 0.43, 0.31, 4, null],
  ["vendor-shallow-crate", 0.43, 0.31, 4, null],
  ["vendor-bread-rack", 0.805, 1.28, 3, null],
  ["vendor-bakery-case", 0.78, 1.36, 3, null],
  ["vendor-vegetable-rack", 1.08, 1.76, 3, null],
  ["vendor-fruit-crate", 0.36, 0.47, 3, null],
  ["vendor-market-table", 1.65, 0.92, 10, null],
  ["vendor-pepperoni-pizza", 0.252, 0.391, 2, null],
  ["vendor-croissant-tray", 0.481, 0.352, 2, null],
  ["vendor-sushi-plates", 0.86, 0.57, 2, null],
  ["vendor-donuts", 0.29, 0.35, 3, null],
  ["vendor-bento", 0.31, 0.22, 3, null],
  ["vendor-asian-dishes", 0.52, 0.56, 3, null],
  ["vendor-market-scan", 0.78, 1.55, 3, null],
] as const;

for (const [file, width, depth, count, oldFile] of models) {
  test(`${file} has ${count} clear street placements`, () => {
    const prop = STREET_PROPS.find((p) => p.file === file);
    const old = STREET_PROPS.find((p) => p.file === oldFile);
    assert.ok(prop);
    assert.equal(prop.spots.length, count);
    for (const spot of prop.spots) {
      if (oldFile) {
        assert.ok(old);
        assert.ok(
          old.spots.every((s) => Math.hypot(spot.x - s.x, spot.z - s.z) > 4),
          "the new vendor replaces the old prop at this location",
        );
      }
      for (const x of [-width / 2, 0, width / 2]) {
        for (const z of [-depth / 2, 0, depth / 2]) {
          const cos = Math.cos(spot.yaw);
          const sin = Math.sin(spot.yaw);
          const point: Vec2 = [
            spot.x + x * cos + z * sin,
            spot.z - x * sin + z * cos,
          ];
          assert.ok(
            CITY_SURFACES.some(
              (s) =>
                (s.kind === "sidewalk" || s.kind === "boardwalk") &&
                pointInPolygon(s.polygon, point),
            ),
            `${file} must fit on the sidewalk or boardwalk at ${point}`,
          );
          assert.ok(
            !CITY_AREA.blockers.some((b) => pointInPolygon(b, point)),
            `${file} must clear buildings and other solids at ${point}`,
          );
        }
      }
    }
  });
}

// Ground-level displays cannot stand over an established tree, lamp or bin.
test("vendor footprints clear existing street furniture centers", () => {
  const imported = new Set<string>(models.map(([name]) => name));
  const fixtures = [
    ...FURNITURE.map(({ kind, x, z }) => ({ kind, x, z })),
    ...PROPS.map(({ kind, position: [x, z] }) => ({ kind, x, z })),
    ...STREET_PROPS.filter((p) => !imported.has(p.file)).flatMap((p) =>
      p.spots.map(({ x, z }) => ({ kind: p.file, x, z })),
    ),
  ];
  for (const [file, width, depth] of models) {
    if (width <= 0.6 && depth <= 0.6) continue;
    const prop = STREET_PROPS.find((p) => p.file === file);
    assert.ok(prop);
    for (const spot of prop.spots) {
      if (spot.y !== 0) continue;
      const cos = Math.cos(spot.yaw);
      const sin = Math.sin(spot.yaw);
      const hit = fixtures.find(({ x, z }) => {
        const dx = x - spot.x;
        const dz = z - spot.z;
        return (
          Math.abs(dx * cos - dz * sin) < width / 2 &&
          Math.abs(dx * sin + dz * cos) < depth / 2
        );
      });
      assert.equal(
        hit,
        undefined,
        `${file} at ${spot.x},${spot.z} overlaps ${hit?.kind}`,
      );
    }
  }
});

// The distance atlas must still show the source glass and translucent covers.
test("translucent vendor distance models keep separate opaque and blended parts", () => {
  for (const name of [
    "ny-hotdog-cart",
    "avika-grill",
    "hotdog-van",
    "sketchfab-food-truck",
  ]) {
    const bytes = readFileSync(
      new URL(
        `../../../../public/models/meshy/street/${name}-lo.glb`,
        import.meta.url,
      ),
    );
    const json: unknown = JSON.parse(
      bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString(),
    );
    assert.ok(
      typeof json === "object" &&
        json !== null &&
        "materials" in json &&
        Array.isArray(json.materials),
      name,
    );
    const modes = json.materials.map((material: unknown) => {
      assert.ok(typeof material === "object" && material !== null);
      return "alphaMode" in material ? material.alphaMode : "OPAQUE";
    });
    if (name === "sketchfab-food-truck") {
      assert.ok(modes.includes("OPAQUE"));
      assert.ok(modes.includes("BLEND"));
    } else {
      assert.deepEqual(modes.sort(), ["BLEND", "OPAQUE"], name);
    }
  }
});

test("food display models rest on the market tables", () => {
  const tables = STREET_PROPS.find(
    (prop) => prop.file === "vendor-market-table",
  );
  assert.ok(tables);
  for (const [file, width, depth] of [
    ["vendor-donuts", 0.29, 0.35],
    ["vendor-bento", 0.31, 0.22],
    ["vendor-asian-dishes", 0.52, 0.56],
    ["vendor-market-scan", 1.55, 0.78],
    ["vendor-sushi-plates", 0.86, 0.57],
    ["vendor-pepperoni-pizza", 0.252, 0.391],
    ["vendor-croissant-tray", 0.481, 0.352],
  ] as const) {
    const prop = STREET_PROPS.find((p) => p.file === file);
    assert.ok(prop);
    for (const spot of prop.spots) {
      assert.equal(spot.y, tables.height);
      assert.ok(
        tables.spots.some(
          (table) =>
            Math.abs(table.x - spot.x) + width / 2 <= 1.65 / 2 &&
            Math.abs(table.z - spot.z) + depth / 2 <= 0.92 / 2,
        ),
      );
    }
  }
});
