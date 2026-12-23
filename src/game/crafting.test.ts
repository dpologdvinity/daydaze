// Crafting spends materials only on an affordable, completed workbench run.
import assert from "node:assert/strict";
import test from "node:test";
import {
  createDefaultSave,
  loadSave,
  serializeSave,
  adoptStoredSave,
} from "./save.ts";
import { cleanPot, GLAZES, TARGETS, type FiredPot } from "./pottery.ts";
import { scorePrize, applyPrize } from "./progression/activities.ts";
import {
  beginCraft,
  finishCraft,
  canCraft,
  CRAFT_SECONDS,
  EMPTY_CRAFTS,
  cleanCrafts,
  mergeCraftRecords,
  mergeCraftSave,
  missingCraftRuns,
  refundCraftRuns,
  subtractCraftRuns,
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

test("two distinct craft receipts use materials once and stale retries cannot restore them", () => {
  const base = createDefaultSave("Guest");
  base.farm.groceries.wheat = 4;
  const first = beginCraft(base, "straw-charm", null, 100, "first");
  const second = beginCraft(base, "straw-charm", null, 100, "second");
  assert.ok(first && second);
  const a = finishCraft(base, first, 3100);
  const b = finishCraft(base, second, 3100);
  const merged = mergeCraftSave(a, b.crafts);
  assert.equal(merged.crafts.records["straw-charm"]?.owned, 2);
  assert.equal(merged.farm.groceries.wheat, 0);
  assert.equal(mergeCraftSave(merged, b.crafts), merged);
  assert.equal(mergeCraftSave(base, a.crafts).farm.groceries.wheat, 2);
});

test("a ceramic receipt consumes the original selected piece and never another piece", () => {
  const base = createDefaultSave("Guest");
  const pot = perfectPot();
  const other = { ...pot, glaze: GLAZES[1].color };
  base.pots = [pot, other];
  base.pottery = other;
  base.garden.produce.sunflower = 2;
  const first = beginCraft(base, "collector-ceramic", 0, 100, "first");
  const second = beginCraft(base, "collector-ceramic", 0, 100, "second");
  assert.ok(first && second);
  const a = finishCraft(base, first, 3100);
  const b = finishCraft(base, second, 3100);
  const retry = mergeCraftSave(base, a.crafts);
  assert.deepEqual(retry.pots, [other]);
  assert.equal(retry.garden.produce.sunflower, 1);
  assert.equal(mergeCraftSave(a, b.crafts), a);
});

test("two guest tabs keep both accepted craft prizes", () => {
  const base = createDefaultSave("Guest");
  base.farm.groceries.wheat = 4;
  const craft = (id: string) => {
    const run = beginCraft(base, "straw-charm", null, 100, id);
    assert.ok(run);
    const done = finishCraft(base, run, 3100);
    assert.ok(done.crafts.last);
    const prize = scorePrize(
      done,
      "crafting",
      done.crafts.last.score,
      Date.now(),
    );
    assert.ok(prize);
    return applyPrize(done, "crafting", prize);
  };
  const a = craft("a");
  const b = craft("b");
  const merged = adoptStoredSave(a, serializeSave(b), base.name);
  assert.ok(merged);
  assert.equal(merged.crafts.records["straw-charm"]?.owned, 2);
  assert.equal(merged.farm.groceries.wheat, 0);
  assert.ok(merged.progression.xp.hustle > a.progression.xp.hustle);
  assert.ok(merged.coins > a.coins);
  assert.equal(
    adoptStoredSave(a, serializeSave(merged), base.name)?.progression.xp.hustle,
    merged.progression.xp.hustle,
  );
});

test("rebasing a craft receipt restores and charges only its original ingredients and pot", () => {
  const base = createDefaultSave("Guest");
  const pot = perfectPot();
  const other = { ...pot, glaze: GLAZES[1].color };
  base.pots = [pot, other];
  base.pottery = other;
  base.garden.produce.sunflower = 2;
  const run = beginCraft(base, "collector-ceramic", 0, 100, "ceramic-rebase");
  assert.ok(run);
  const done = finishCraft(base, run, 3100);
  assert.equal(missingCraftRuns(done.crafts, base.crafts), true);
  assert.equal(missingCraftRuns(done.crafts, done.crafts), false);
  const refunded = refundCraftRuns(done, base.crafts, done.crafts);
  assert.equal(refunded.garden.produce.sunflower, 2);
  assert.deepEqual(refunded.pots, [other, pot]);
  assert.equal(refunded.pottery, pot);
  const charged = subtractCraftRuns(refunded, done.crafts, base.crafts);
  assert.equal(charged.garden.produce.sunflower, 1);
  assert.deepEqual(charged.pots, [other]);
  assert.equal(charged.pottery, other);
  assert.equal(
    refundCraftRuns(done, done.crafts, done.crafts).garden.produce.sunflower,
    done.garden.produce.sunflower,
  );
});
