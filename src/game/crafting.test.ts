// Crafting spends materials only on an affordable, completed workbench run.
import assert from "node:assert/strict";
import test from "node:test";
import {
  createDefaultSave,
  loadSave,
  serializeSave,
  adoptStoredSave,
} from "./core/save.ts";
import {
  cleanPot,
  GLAZES,
  TARGETS,
  type FiredPot,
} from "./minigames/pottery.ts";
import { scorePrize, applyPrize } from "./progression/activities.ts";
import { rebaseHobbyMaterials } from "./progression/hobbyMilestones.ts";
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
  assert.equal(result.crafts.history?.at(-1)?.potKey, "15009fab76d60a3f");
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

test("a selected ceramic keeps its identity across property order changes", () => {
  const save = createDefaultSave("Guest");
  const pot = perfectPot();
  save.pots = [pot];
  save.pottery = pot;
  save.garden.produce.sunflower = 1;
  const run = beginCraft(save, "collector-ceramic", 0, 100, "ordered");
  assert.ok(run);
  const reordered: FiredPot = {
    score: pot.score,
    glaze: pot.glaze,
    target: pot.target,
    clay: {
      height: pot.clay.height,
      right: [...pot.clay.right],
      left: [...pot.clay.left],
    },
  };
  const result = finishCraft({ ...save, pots: [reordered] }, run, 3100);
  assert.equal(result.crafts.records["collector-ceramic"]?.owned, 1);
  assert.deepEqual(result.pots, []);
  const changedPots: FiredPot[] = [
    { ...pot, glaze: GLAZES[1].color },
    { ...pot, target: "bowl" },
    { ...pot, score: 99 },
    { ...pot, clay: { ...pot.clay, height: pot.clay.height + 0.01 } },
    {
      ...pot,
      clay: { ...pot.clay, left: pot.clay.left.map((value) => value + 0.01) },
    },
    {
      ...pot,
      clay: { ...pot.clay, right: pot.clay.right.map((value) => value + 0.01) },
    },
  ];
  for (const changed of changedPots) {
    const current = { ...save, pots: [changed] };
    assert.equal(finishCraft(current, run, 3100), current);
  }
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

test("a refused ceramic completion cannot replay after a new firing and craft", () => {
  const initial = createDefaultSave("Guest");
  const original = perfectPot();
  const newPot = { ...original, glaze: GLAZES[1].color };
  const spare = { ...original, glaze: GLAZES[2].color };
  const remote = { ...original, glaze: GLAZES[3].color };
  initial.pots = [original];
  initial.pottery = original;
  initial.garden.produce.sunflower = 1;
  const craft = (save: typeof initial, id: string) => {
    const run = beginCraft(save, "collector-ceramic", 0, 100, id);
    assert.ok(run);
    return finishCraft(save, { ...run, accountPending: true }, 3100);
  };
  const uploaded = craft(initial, "refused");
  const fired = {
    ...uploaded,
    pots: [newPot],
    pottery: newPot,
    garden: {
      ...uploaded.garden,
      produce: { ...uploaded.garden.produce, sunflower: 1, herb: 1 },
    },
  };
  const current = { ...craft(fired, "newer"), pots: [spare], pottery: spare };
  const accepted = {
    ...craft(initial, "accepted"),
    pots: [remote],
    pottery: remote,
  };
  const merged = rebaseHobbyMaterials(uploaded, current, accepted);
  assert.deepEqual(
    merged.crafts.history?.map((entry) => entry.id),
    ["accepted", "newer"],
  );
  assert.equal(merged.crafts.records["collector-ceramic"]?.owned, 2);
  assert.equal(merged.garden.produce.sunflower, 0);
  assert.equal(merged.garden.produce.herb, 1);
  assert.deepEqual(merged.pots, [remote, spare]);
  assert.equal(merged.pottery, spare);
});

test("pottery rebase preserves the count of identical pieces and independent additions", () => {
  const base = createDefaultSave("Guest");
  const pot = perfectPot();
  const remote = { ...pot, glaze: GLAZES[1].color };
  const newer = { ...pot, glaze: GLAZES[2].color };
  const uploaded = { ...base, pots: [pot, pot], pottery: pot };
  const accepted = { ...uploaded, pots: [pot, pot, remote], pottery: remote };
  const current = { ...uploaded, pots: [pot, newer], pottery: newer };
  const merged = rebaseHobbyMaterials(uploaded, current, accepted);
  assert.deepEqual(merged.pots, [pot, remote, newer]);
  assert.equal(merged.pottery, newer);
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

test("cleanCrafts rejects malformed records, receipts and last-craft data", () => {
  assert.equal(cleanCrafts("nope"), EMPTY_CRAFTS);
  assert.deepEqual(cleanCrafts({ records: "x" }), EMPTY_CRAFTS);
  const save = createDefaultSave("Guest");
  const pot = perfectPot();
  save.pots = [pot];
  save.garden.produce.sunflower = 2;
  const run = beginCraft(save, "collector-ceramic", 0, 0, "ceramic-clean");
  assert.ok(run);
  const done = finishCraft(save, run, 3100);
  const good = structuredClone(done.crafts);
  assert.equal(cleanCrafts(good).history?.length, 1);
  const entry = good.history?.[0];
  assert.ok(entry);
  const withEntry = (patch: object) =>
    cleanCrafts({ ...good, history: [{ ...entry, ...patch }] });
  for (const bad of [
    { id: "bad id!" },
    { recipe: "fake" },
    { recipe: "paper-star" },
    { score: 101 },
    { sequence: 99 },
    { sequence: 0 },
    { potKey: undefined },
    { potKey: "XYZ" },
  ])
    assert.equal(withEntry(bad).history, undefined);
  assert.equal(
    cleanCrafts({ ...good, history: [entry, entry] }).history?.length,
    1,
  );
  assert.equal(withEntry({ pot: { bad: true } }).history?.[0]?.pot, undefined);
  assert.equal(withEntry({ confirmed: true }).history?.[0]?.confirmed, true);
  assert.equal(
    withEntry({ accountPending: true }).history?.[0]?.accountPending,
    true,
  );
  assert.equal(cleanCrafts({ ...good, history: "x" }).history, undefined);
  for (const last of [
    null,
    { id: "!", recipe: "collector-ceramic", score: 5 },
    { id: "a", recipe: "fake", score: 5 },
    { id: "a", recipe: "paper-star", score: 5 },
    { id: "a", recipe: "collector-ceramic", score: 500 },
  ])
    assert.equal(cleanCrafts({ ...good, last }).last, null);
  const planter = (pot: unknown) =>
    cleanCrafts({
      records: { "clay-planter": { crafted: 1, owned: 1, best: 80, pot } },
    }).records["clay-planter"];
  assert.equal(planter(undefined), undefined);
  assert.equal(planter(pot)?.pot?.score, 100);
  assert.equal(
    cleanCrafts({
      records: {
        "paper-star": { crafted: 0, owned: 0, best: 0 },
        "woven-basket": { crafted: 1, owned: 1, best: -1 },
      },
    }).sequence,
    0,
  );
});

test("beginCraft and finishCraft refuse invalid runs", () => {
  const save = createDefaultSave("Guest");
  const pot = perfectPot();
  save.pots = [pot];
  save.garden.produce.sunflower = 1;
  assert.equal(beginCraft(save, "paper-star", null, 0, "bad id!"), null);
  assert.equal(beginCraft(save, "paper-star", null, Number.NaN, "ok"), null);
  assert.equal(canCraft(save, "collector-ceramic", null), false);
  assert.equal(canCraft(save, "collector-ceramic", 5), false);
  assert.equal(canCraft(save, "clay-planter", 0), false);
  const run = beginCraft(save, "collector-ceramic", 0, 0, "ceramic-gone");
  assert.ok(run);
  assert.equal(finishCraft({ ...save, pots: [] }, run, 3100).pots.length, 0);
  assert.equal(
    finishCraft({ ...save, pots: [] }, run, 3100).crafts.sequence,
    0,
  );
  assert.equal(
    finishCraft({ ...save, pots: [{ ...pot, score: 96 }] }, run, 3100).crafts
      .sequence,
    0,
  );
  const capped = {
    ...save,
    crafts: {
      ...save.crafts,
      records: { "paper-star": { crafted: 10_000, owned: 0, best: 80 } },
    },
  };
  const star = beginCraft(capped, "paper-star", null, 0, "star-cap");
  assert.ok(star);
  assert.equal(finishCraft(capped, star, 3100), capped);
});

test("merging craft records keeps the better piece and ignores unchanged records", () => {
  const pot = perfectPot();
  const other = { ...pot, glaze: GLAZES[1].color };
  const rec = (crafted: number, best: number, p?: FiredPot) => ({
    ...EMPTY_CRAFTS,
    sequence: crafted,
    records: {
      "clay-planter": {
        crafted,
        owned: crafted,
        best,
        ...(p ? { pot: p } : {}),
      },
    },
  });
  assert.equal(mergeCraftRecords(rec(1, 90, pot), rec(1, 90, pot)).sequence, 1);
  assert.equal(mergeCraftRecords(rec(1, 90, pot), EMPTY_CRAFTS).sequence, 1);
  const kept = mergeCraftRecords(rec(2, 95, pot), rec(3, 90, other));
  assert.equal(kept.records["clay-planter"]?.pot, pot);
  assert.equal(kept.sequence, 3);
  const taken = mergeCraftRecords(rec(1, 80, pot), rec(2, 90, other));
  assert.equal(taken.records["clay-planter"]?.pot, other);
  assert.equal(
    mergeCraftRecords(EMPTY_CRAFTS, rec(1, 80)).records["clay-planter"]?.pot,
    undefined,
  );
});

test("merging craft saves handles receipt-less, known and duplicate receipts", () => {
  const save = createDefaultSave("Guest");
  save.farm.groceries.wheat = 3;
  save.garden.produce.sunflower = 1;
  const run = beginCraft(save, "woven-basket", null, 0, "basket-merge");
  assert.ok(run);
  const done = finishCraft(save, run, 3100);
  const { history: _h, ...withoutReceipt } = done.crafts;
  assert.equal(mergeCraftSave(done, withoutReceipt), done);
  assert.equal(
    mergeCraftSave(save, done.crafts, () => true).crafts.sequence,
    0,
  );
  assert.equal(mergeCraftSave(done, done.crafts), done);
  const noWheat = {
    ...save,
    farm: { ...save.farm, groceries: { ...save.farm.groceries, wheat: 0 } },
  };
  assert.equal(mergeCraftSave(noWheat, done.crafts).crafts.sequence, 0);
  const pending = {
    ...done.crafts,
    history: (done.crafts.history ?? []).map((e) => ({
      ...e,
      accountPending: true as const,
      confirmed: true as const,
    })),
  };
  const merged = mergeCraftSave(save, pending);
  assert.equal(merged.crafts.history?.[0]?.confirmed, true);
});
