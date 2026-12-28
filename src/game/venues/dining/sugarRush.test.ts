// Sugar Rush's Meshy decor: the corner tree and the shelf moon stay inside the
// room, leave the street door, spawn and walking lanes clear, and the moon's
// shelf sits above the podium dancers.
import assert from "node:assert/strict";
import test from "node:test";
import {
  BAR,
  BLOCKERS,
  CANDY_MOON,
  EXIT,
  FLOOR_BOUNDS,
  PODIUM_RADIUS,
  PODIUM_TOP,
  PODIUMS,
  RIBBON_TREE,
  SPAWN,
} from "./sugarRush.ts";

const { x0, x1, z0, z1 } = FLOOR_BOUNDS;

test("the ribbon tree's plinth is inside the floor, between the east podium and the bar, off the gumball machines", () => {
  const h = RIBBON_TREE.plinthHalf;
  const [x, z] = RIBBON_TREE.at;
  assert.ok(x - h >= x0 && x + h <= x1 && z - h >= z0 && z + h <= z1);
  // north of the bar, east of the east podium, with a body's width to pass
  const [px] = PODIUMS[1] ?? [0, 0];
  assert.ok(z + RIBBON_TREE.size.width / 2 < BAR.z0);
  assert.ok(x - h > px + PODIUM_RADIUS);
  // the south-east gumball machines stand at (5, 4.6) and (5, 5.4)
  assert.ok(z < 0);
  // the spawn and exit are on the middle line, far from it
  for (const [sx, sz] of [SPAWN, EXIT]) {
    assert.ok(Math.hypot(sx - x, sz - z) > 5);
  }
  assert.ok(BLOCKERS.length > 0);
});

test("the candy moon's shelf is on the back wall over the west podium, above the dancer", () => {
  const { at, shelf, shelfTop, size } = CANDY_MOON;
  assert.ok(at[1] - shelf.depth / 2 >= z0 - 0.5, "against the back wall");
  const [px] = PODIUMS[0] ?? [0, 0];
  assert.ok(Math.abs(at[0] - px) <= PODIUM_RADIUS + 1);
  // a 1.7 m doll on the podium, with a head's clearance
  assert.ok(shelfTop - shelf.thick > PODIUM_TOP + 1.7 + 0.1);
  // the neon sign spans x -2.6..2.6
  assert.ok(at[0] + shelf.width / 2 < -2.6);
  // clear of the 4.2 m ceiling
  assert.ok(shelfTop + size.height < 4.2);
});
