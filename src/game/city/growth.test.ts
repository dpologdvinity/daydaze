// City growth: lawns, tree pits and dunes grow things, dune grass stays on the
// sand, and the whole city is planted within budget.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DECK } from "./buildings/boardwalk.ts";
import {
  ALL_GROWTH,
  duneGrowth,
  lawnGrowth,
  treePitGrowth,
  yardShrubs,
} from "./growth.ts";
import { GALLERY_Z, PROPS, SUBURB_LAWNS, WATER_Z } from "./layout.ts";
import { GROWTH_MODELS } from "./park/park.ts";

test("lawns, tree pits and dunes all grow something", () => {
  assert.ok(lawnGrowth().length > 500, "front lawns");
  assert.ok(
    treePitGrowth().length >= 7 * PROPS.filter((p) => p.kind === "tree").length,
    "a ring of tufts round every street tree",
  );
  assert.ok(duneGrowth().length > 100, "dune grass");
});

test("dune grass stays on the sand between the deck and the water", () => {
  for (const g of duneGrowth()) {
    assert.ok(g.z > DECK.z1 && g.z < WATER_Z, `dune tuft at ${g.x},${g.z}`);
    assert.ok(Math.abs(g.x - 24) >= 6, "none on the pier's approach");
  }
});

test("the whole city's growth stays a size the client can sort on each plan reload", () => {
  assert.ok(ALL_GROWTH.length < 12_000, `${ALL_GROWTH.length} tufts`);
});

test("front yards get shrubs: high tier only, inside the lawn, with a gap for the path", () => {
  const shrubs = yardShrubs();
  assert.ok(shrubs.length > 40, `${shrubs.length} yard shrubs`);
  for (const g of shrubs) {
    assert.ok(g.detail, "the low tier keeps only grass");
    assert.ok(g.kind in GROWTH_MODELS, g.kind);
    const lawn = SUBURB_LAWNS.find((l) => {
      const xs = l.polygon.map(([x]) => x);
      const zs = l.polygon.map(([, z]) => z);
      return (
        g.x >= Math.min(...xs) &&
        g.x <= Math.max(...xs) &&
        g.z >= Math.min(...zs) &&
        g.z <= Math.max(...zs)
      );
    });
    assert.ok(lawn, `shrub at ${g.x},${g.z} is on a lawn`);
    // nothing in the strip between the sidewalk and the house's door line
    const mid = lawn.polygon.reduce((n, [x]) => n + x, 0) / lawn.polygon.length;
    assert.ok(Math.abs(g.x - mid) >= 1.6, "the path to the door stays clear");
    assert.ok(Math.abs(g.z - GALLERY_Z) > 10, "off the sidewalk");
  }
});
