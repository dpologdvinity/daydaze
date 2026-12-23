// Crafting spends materials only on an affordable, completed workbench run.
import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultSave, loadSave, serializeSave } from "./save.ts";
import { cleanPot, GLAZES, TARGETS, type FiredPot } from "./pottery.ts";
import {
  beginCraft,
  finishCraft,
  canCraft,
  CRAFT_SECONDS,
  EMPTY_CRAFTS,
  cleanCrafts,
  mergeCraftRecords,
} from "./crafting.ts";

function perfectPot(): FiredPot {
  const t = TARGETS.vase;
  const pot = cleanPot({
    target: "vase",
    glaze: GLAZES[0].color,
    clay: {
      height: t.height,
      left: [...t.radii],
      right: [...t.radii],
    },
  });
  assert.ok(pot && pot.score === 100);
  return pot;
}

test("legacy saves have a free practice craft", () => {
  const save = loadSave("{}", "Guest");
  assert.deepEqual(save.crafts, EMPTY_CRAFTS);
  assert.equal(canCraft(save, "paper-star"), true);
  assert.equal(canCraft(save, "woven-basket"), false);
});

test("a workbench consumes farm and garden materials once, and stores a keepsake", () => {
  const save = createDefaultSave("Guest");
  save.farm.groceries.wheat = 3;
  save.garden.produce.sunflower = 1;
  const run = beginCraft(save, "woven-basket", null, 100, "run-a");
  assert.ok(run);
  assert.equal(finishCraft(save, run, 100), save);
  const result = finishCraft(save, run, 100 + CRAFT_SECONDS * 1000);
  assert.notEqual(result, save);
  assert.equal(result.farm.groceries.wheat, 0);
  assert.equal(result.garden.produce.sunflower, 0);
  assert.equal(result.crafts.records["woven-basket"]?.owned, 1);
  assert.equal(result.crafts.records["woven-basket"]?.crafted, 1);
  assert.equal(finishCraft(result, run, 11000), result);
  assert.equal(save.farm.groceries.wheat, 3);
  assert.deepEqual(
    loadSave(serializeSave(result), "Guest").crafts,
    result.crafts,
  );
});

test("fine pottery is an earned rare material; consume the selected saved piece only", () => {
  const save = createDefaultSave("Guest");
  const pot = perfectPot();
  const other = { ...perfectPot(), glaze: GLAZES[1].color };
  save.pots = [pot, other];
  save.pottery = other;
  save.garden.produce.sunflower = 1;
  assert.equal(canCraft(save, "collector-ceramic", 0), true);
  const run = beginCraft(save, "collector-ceramic", 0, 100, "run-b");
  assert.ok(run);
  const result = finishCraft(save, run, 100 + CRAFT_SECONDS * 1000);
  assert.deepEqual(result.pots, [other]);
  assert.equal(result.pottery, other);
  assert.deepEqual(result.crafts.records["collector-ceramic"]?.pot, pot);
  assert.equal(result.garden.produce.sunflower, 0);
  assert.equal(
    finishCraft(
      { ...save, pots: [other], pottery: other },
      run,
      100 + CRAFT_SECONDS * 1000,
    ).crafts.sequence,
    0,
  );
});

test("invalid inventory and recipe data cannot become crafted keepsakes", () => {
  assert.deepEqual(
    cleanCrafts({
      records: {
        fake: { crafted: 1, owned: 1, best: 90 },
        "paper-star": { crafted: 1, owned: 2, best: 999 },
      },
    }),
    EMPTY_CRAFTS,
  );
});

test("stale saves retain distinct craft records and their highest quality", () => {
  const first = cleanCrafts({
    records: {
      "paper-star": { crafted: 2, owned: 2, best: 90 },
    },
  });
  const second = cleanCrafts({
    records: {
      "paper-star": { crafted: 1, owned: 1, best: 95 },
      "woven-basket": { crafted: 1, owned: 1, best: 80 },
    },
  });
  const merged = mergeCraftRecords(first, second);
  assert.deepEqual(merged.records, {
    "paper-star": { crafted: 2, owned: 2, best: 95 },
    "woven-basket": { crafted: 1, owned: 1, best: 80 },
  });
  assert.equal(merged.sequence, 3);
  assert.equal(mergeCraftRecords(merged, second), merged);
});
