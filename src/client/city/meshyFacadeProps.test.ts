// The Meshy props placed from the facade recipes (meshyFacadeProps.ts) are
// priced on top of the budget's own street props: wherever she stands, the low
// tier's city plus these still fits 250 draw calls and 600k triangles.
import assert from "node:assert/strict";
import test from "node:test";
import { lowTierCost } from "../../game/city/budget.ts";
import { MESHY_TWINS } from "../../game/city/meshyStreet.ts";
import type { Vec2 } from "../../game/world/walk.ts";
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
      assert.ok(cost.drawCalls <= 250, `${cost.drawCalls} draw calls at ${at}`);
      if (cost.triangles > worst.tris) worst = { tris: cost.triangles, at };
    }
  assert.ok(worst.tris < 600_000, `${worst.tris} triangles at ${worst.at}`);
});
