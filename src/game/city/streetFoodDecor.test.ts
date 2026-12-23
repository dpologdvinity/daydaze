// The imported street vendors occupy clear, walkable roadside footprints.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CITY_AREA, CITY_SURFACES } from "./layout.ts";
import { pointInPolygon, type Vec2 } from "../walk.ts";
import { STREET_PROPS } from "./meshyStreet.ts";

const models = [
  ["ny-hotdog-cart", 2.3, 1.6, 5, "hotdog-cart"],
  ["avika-grill", 3.4, 1.3, 3, "vendor-table"],
  ["hotdog-van", 2.6, 4.7, 3, "food-truck"],
  ["icecream-van", 2, 4.3, 3, "food-truck"],
] as const;

for (const [file, width, depth, count, oldFile] of models) {
  test(`${file} has ${count} clear street placements without duplicate old props`, () => {
    const prop = STREET_PROPS.find((p) => p.file === file);
    const old = STREET_PROPS.find((p) => p.file === oldFile);
    assert.ok(prop);
    assert.ok(old);
    assert.equal(prop.spots.length, count);
    for (const spot of prop.spots) {
      assert.ok(
        old.spots.every((s) => Math.hypot(spot.x - s.x, spot.z - s.z) > 4),
        "the new vendor replaces the old prop at this location",
      );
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
