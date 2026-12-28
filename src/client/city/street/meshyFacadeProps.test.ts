// The Meshy props placed from the facade recipes (meshyFacadeProps.ts) are
// priced on top of the budget's own street props; caps are re-baselined in
// #1611 to match budget.ts after pricing real-city chunks, walk-in shells,
// signs, tree pits, curb ramps, outskirts, ground, and the player doll.
import assert from "node:assert/strict";
import test from "node:test";
import { lowTierCost, meshyStreetCost } from "../../../game/city/budget.ts";
import {
  MESHY_TWINS,
  STREET_PROPS,
} from "../../../game/city/street/meshyStreet.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import { facadeStreetProps } from "./meshyFacadeProps.ts";

const FACADE = facadeStreetProps();

test("every facade prop the low tier draws has a distance twin priced in the budget", () => {
  for (const p of FACADE) {
    if (p.highOnly || p.live) continue;
    assert.ok(MESHY_TWINS.has(p.file), p.file);
    assert.ok(p.spots.length > 0, p.file);
  }
});

test("the facade props keep the low tier inside its budget everywhere", () => {
  let worst: { tris: number; at: Vec2 } = { tris: 0, at: [0, 0] };
  for (let x = -432; x <= 432; x += 32)
    for (let z = -320; z <= 368; z += 32) {
      const at: Vec2 = [x, z];
      const cost = lowTierCost(at, true, FACADE);
      assert.ok(cost.drawCalls <= 335, `${cost.drawCalls} draw calls at ${at}`);
      if (cost.triangles > worst.tris) worst = { tris: cost.triangles, at };
    }
  assert.ok(worst.tris < 695_000, `${worst.tris} triangles at ${worst.at}`);
});

test("the Beachside vietnam-drinks-cart view prices the cart and stays within the interim low-tier baseline", () => {
  const at: Vec2 = [261, 276.8];
  const props = meshyStreetCost(at, [...STREET_PROPS, ...FACADE]);
  assert.ok(props.byModel["meshy/street/vietnam-drinks-cart-lo"] > 0);
  const cost = lowTierCost(at, true, FACADE);
  assert.ok(cost.drawCalls <= 270, `${cost.drawCalls} draw calls at ${at}`);
  assert.ok(cost.triangles < 420_000, `${cost.triangles} triangles at ${at}`);
});
