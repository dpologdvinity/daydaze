// Belt Sushi Yard's plate tiers: every Sushi Catch plate kind rides on a real
// tier, tiers are distinct colors and their prices only go up.
import assert from "node:assert/strict";
import { test } from "node:test";
import { PLATES } from "../../../../game/minigames/sushiCatch.ts";
import { TIERS, TIER_OF, plateColor } from "./plates.ts";

test("every plate kind has a tier that exists", () => {
  for (const { id } of PLATES)
    assert.ok(
      TIERS.some((t) => t.id === TIER_OF[id]),
      `${id} has no tier`,
    );
});

test("a plate kind is served on its tier's color", () => {
  for (const { id } of PLATES) {
    const tier = TIERS.find((t) => t.id === TIER_OF[id]);
    assert.equal(plateColor(id), tier?.color);
  }
});

test("tier colors differ and prices rise from white to black", () => {
  assert.equal(new Set(TIERS.map((t) => t.color)).size, TIERS.length);
  const prices = TIERS.map((t) => Number(t.price.slice(1)));
  assert.deepEqual(
    prices,
    [...prices].sort((a, b) => a - b),
  );
});
