// The Meshy lantern finial stands on the Jade Tea House's roof (game/city/
// meshyDecor.ts): inside its footprint, on the roof slab, and clear of the roof
// units realFacade.ts puts there (air conditioners, dishes, water tanks).
import assert from "node:assert/strict";
import test from "node:test";
import { BUILDINGS } from "../../game/city/layout.ts";
import { DECOR, sizeOf } from "../../game/city/meshyDecor.ts";
import { pointInPolygon } from "../../game/walk.ts";
import { roofSpots, waterTowerSpots } from "./realFacade.ts";

/** A roof unit's roof slab sits this far under the building's height (realFacade.ts). */
const SLAB_DROP = 0.14;

const finial = DECOR.find((p) => p.id === "jade-tea-house-finial");
const house = BUILDINGS.find((b) => b.sign?.text === "JADE TEA HOUSE");

test("the finial stands on the Jade Tea House's roof slab", () => {
  assert.ok(finial && house);
  const [x, y, z] = finial.position;
  const [width, , depth] = sizeOf(finial);
  assert.ok(Math.abs(y - (house.height - SLAB_DROP)) < 1e-9);
  // the whole foot is inside the footprint, with a parapet's width to spare
  for (const [dx, dz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    const corner = [x + (dx * (width + 2)) / 2, z + (dz * (depth + 2)) / 2];
    assert.ok(
      pointInPolygon(house.footprint, [corner[0] ?? 0, corner[1] ?? 0]),
    );
  }
});

test("the finial is clear of every roof unit", () => {
  assert.ok(finial);
  const [x, , z] = finial.position;
  const { hvac, dishes } = roofSpots();
  for (const unit of [...hvac, ...dishes, ...waterTowerSpots()]) {
    const gap = Math.hypot(unit.x - x, unit.z - z);
    // a unit is up to about 3 m across; the finial's foot is about 1.7 m
    assert.ok(gap > 3, `a roof unit at ${unit.x}, ${unit.z} is ${gap} m away`);
  }
});

test("the finial is drawn from the avenue's length", () => {
  assert.ok(finial);
  // a 6 m accent must show down the avenue on the high tier and a block away on low
  assert.ok(finial.reach.high >= 250 && finial.reach.low >= 100);
});
