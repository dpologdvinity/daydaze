// A facade crown clears its building's sign band and stays under the roofline.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILDINGS } from "../../../game/city/layout.ts";
import { PLACED_CROWNS } from "../../../game/city/buildings/facadeCrowns.ts";
import { recipeOf } from "./realFacade.ts";

for (const { crown, walkIn } of PLACED_CROWNS) {
  test(`${crown.venue}: the crown stands above the sign band, under the roof`, () => {
    const building = BUILDINGS.find((b) => b.id === walkIn.building);
    assert.ok(building, walkIn.building);
    // the ground floor's wall and its sign band end at groundHeight
    const groundH = Math.min(
      recipeOf(building).groundHeight,
      building.height - 1,
    );
    assert.ok(crown.bottom >= groundH, `${crown.bottom} < ${groundH}`);
    assert.ok(crown.bottom + crown.height < building.height);
  });
}
