// Recipe completion consumes the pantry and records progress atomically.
import test from "node:test";
import assert from "node:assert/strict";
import {
  confirmEveryReceipt,
  historyFull,
} from "./progression/hobbyHistory.ts";
import { rebaseHobbyMaterials } from "./progression/hobbyMilestones.ts";
import { createDefaultSave, loadSave, serializeSave } from "./save.ts";
import {
  RECIPES,
  beginRecipe,
  answerRecipe,
  finishRecipe,
  canCook,
  cleanCooking,
  mergeCookingRecords,
  mergeCookingSave,
  recipeMealReady,
  missingCookingRuns,
  subtractCookingRuns,
  EMPTY_COOKING,
} from "./cooking.ts";

test("old saves start with an empty recipe journal and free practice", () => {
  const save = loadSave("{}", "Guest");
  assert.deepEqual(save.cooking, EMPTY_COOKING);
  assert.equal(canCook(save, "practice"), true);
  assert.equal(canCook(save, "tomato-salad"), false);
});

test("one complete recipe uses produce from both gardens and updates its record", () => {
  const save = createDefaultSave("Guest");
  save.farm.groceries.tomato = 1;
  save.garden.produce.tomato = 1;
  save.garden.produce.herb = 1;
  let run = beginRecipe(save.cooking, "tomato-salad");
  assert.equal(finishRecipe(save, run), save);
  for (const step of RECIPES["tomato-salad"].steps)
    run = answerRecipe(run, step);
  const next = finishRecipe(save, run);
  assert.equal(next.farm.groceries.tomato, 0);
  assert.equal(next.garden.produce.tomato, 0);
  assert.equal(next.garden.produce.herb, 0);
  assert.equal(next.cooking.records["tomato-salad"]?.completed, 1);
  assert.equal(next.cooking.records["tomato-salad"]?.best, 100);
  assert.equal(save.farm.groceries.tomato, 1);
  assert.equal(finishRecipe(next, run), next);
  assert.deepEqual(
    loadSave(serializeSave(next), "Guest").cooking,
    next.cooking,
  );
});

test("missing ingredients at completion leave the pantry and record untouched", () => {
  const save = createDefaultSave("Guest");
  save.farm.groceries.tomato = 2;
  let run = beginRecipe(save.cooking, "tomato-salad");
  for (const step of RECIPES["tomato-salad"].steps)
    run = answerRecipe(run, step);
  assert.equal(finishRecipe(save, run), save);
  assert.equal(save.farm.groceries.tomato, 2);
});

test("wrong steps reduce the score, and free practice does not consume produce", () => {
  const save = createDefaultSave("Guest");
  let run = beginRecipe(save.cooking, "practice");
  for (let i = 0; i < 4; i++) run = answerRecipe(run, "plate");
  assert.equal(run.score, 25);
  assert.equal(answerRecipe(run, "plate"), run);
  const next = finishRecipe(save, run);
  assert.equal(next.farm, save.farm);
  assert.equal(next.garden, save.garden);
  assert.equal(next.cooking.records.practice?.best, 25);
});

test("cooking records are bounded and unknown recipes are ignored", () => {
  const clean = cleanCooking({
    records: {
      practice: { completed: 2, best: 100 },
      imaginary: { completed: 95, best: 100 },
      "tomato-salad": { completed: 0, best: 999 },
    },
  });
  assert.deepEqual(clean.records, { practice: { completed: 2, best: 100 } });
});

test("recipe records combine permanent bests from distinct snapshots", () => {
  const base = cleanCooking({
    records: { practice: { completed: 4, best: 75 } },
  });
  const other = cleanCooking({
    records: {
      practice: { completed: 2, best: 100 },
      "tomato-salad": { completed: 1, best: 75 },
    },
  });
  const merged = mergeCookingRecords(base, other);
  assert.deepEqual(merged.records, {
    practice: { completed: 4, best: 100 },
    "tomato-salad": { completed: 1, best: 75 },
  });
  assert.equal(merged.sequence, 5);
  assert.equal(mergeCookingRecords(merged, other), merged);
});

test("independent recipes replay against the pantry once and a competing recipe cannot spend missing ingredients", () => {
  const base = createDefaultSave("Guest");
  base.farm.groceries.tomato = 4;
  base.garden.produce.herb = 2;
  function cook(id: string) {
    let run = beginRecipe(base.cooking, "tomato-salad", id);
    for (const step of RECIPES["tomato-salad"].steps)
      run = answerRecipe(run, step);
    return finishRecipe(base, run);
  }
  const first = cook("first");
  const second = cook("second");
  const merged = mergeCookingSave(first, second.cooking);
  assert.equal(merged.cooking.records["tomato-salad"]?.completed, 2);
  assert.equal(merged.farm.groceries.tomato, 0);
  assert.equal(merged.garden.produce.herb, 0);
  assert.equal(mergeCookingSave(merged, second.cooking), merged);
  const retry = mergeCookingSave(base, first.cooking);
  assert.equal(retry.farm.groceries.tomato, 2);
  assert.equal(retry.garden.produce.herb, 1);
  assert.equal(retry.cooking.records["tomato-salad"]?.completed, 1);
  const insufficient = {
    ...first,
    farm: { ...first.farm, groceries: { ...first.farm.groceries, tomato: 0 } },
  };
  assert.equal(mergeCookingSave(insufficient, second.cooking), insufficient);
});

test("a confirmed cloud recipe never evicts an unacknowledged pending recipe", () => {
  const base = createDefaultSave("Guest");
  let local = base;
  for (let i = 1; i <= 128; i++) {
    let run = beginRecipe(local.cooking, "practice", `local-${i}`);
    for (const step of RECIPES.practice.steps) run = answerRecipe(run, step);
    local = finishRecipe(local, { ...run, accountPending: true });
  }
  assert.equal(historyFull(local.cooking.history, true), true);
  let remoteRun = beginRecipe(base.cooking, "practice", "cloud-1");
  for (const step of RECIPES.practice.steps)
    remoteRun = answerRecipe(remoteRun, step);
  const remote = finishRecipe(base, remoteRun);
  const confirmed = {
    ...remote.cooking,
    history: confirmEveryReceipt(remote.cooking.history) ?? [],
  };
  const merged = mergeCookingSave(local, confirmed);
  assert.equal(merged.cooking.records.practice?.completed, 129);
  assert.ok(merged.cooking.history?.some((entry) => entry.id === "local-1"));
  assert.ok(merged.cooking.history?.some((entry) => entry.id === "cloud-1"));
  assert.equal(historyFull(merged.cooking.history, true), true);
  assert.equal(
    historyFull(confirmEveryReceipt(merged.cooking.history), true),
    false,
  );
});

test("retained pending recipes do not replay expired confirmed cloud receipts", () => {
  const base = createDefaultSave("Guest");
  function cook(save: typeof base, id: string, confirmed = false) {
    let run = beginRecipe(save.cooking, "practice", id);
    for (const step of RECIPES.practice.steps) run = answerRecipe(run, step);
    return finishRecipe(save, {
      ...run,
      accountPending: true,
      ...(confirmed ? { confirmed: true as const } : {}),
    });
  }
  let local = cook(base, "pending");
  let cloud = base;
  let stale = base;
  for (let i = 1; i <= 130; i++) {
    cloud = cook(cloud, `remote-${i}`, true);
    local = mergeCookingSave(local, cloud.cooking);
    if (i === 128) stale = cloud;
  }
  assert.equal(local.cooking.sequence, 131);
  assert.equal(mergeCookingSave(local, stale.cooking), local);
  let waiting = base;
  for (let i = 1; i <= 512; i++) waiting = cook(waiting, `waiting-${i}`);
  const merged = mergeCookingSave(
    waiting,
    cook(base, "confirmed", true).cooking,
  );
  assert.equal(
    merged.cooking.history?.filter((entry) => !entry.confirmed).length,
    512,
  );
  assert.ok(merged.cooking.history?.some((entry) => entry.id === "waiting-1"));
});

test("a rejected upload cannot replay after a later harvest and recipe", () => {
  const initial = createDefaultSave("Guest");
  initial.farm.groceries.tomato = 2;
  initial.garden.produce.herb = 1;
  function cook(save: typeof initial, id: string) {
    let run = beginRecipe(save.cooking, "tomato-salad", id);
    for (const step of RECIPES["tomato-salad"].steps)
      run = answerRecipe(run, step);
    return finishRecipe(save, { ...run, accountPending: true });
  }
  const uploaded = cook(initial, "refused");
  const harvested = {
    ...uploaded,
    farm: {
      ...uploaded.farm,
      groceries: { ...uploaded.farm.groceries, tomato: 2, carrot: 1 },
    },
    garden: {
      ...uploaded.garden,
      produce: { ...uploaded.garden.produce, herb: 1 },
    },
  };
  const current = cook(harvested, "newer");
  const accepted = createDefaultSave("Guest");
  accepted.farm.groceries.tomato = 2;
  accepted.garden.produce.herb = 1;
  const merged = rebaseHobbyMaterials(uploaded, current, accepted);
  assert.deepEqual(
    merged.cooking.history?.map((entry) => entry.id),
    ["newer"],
  );
  assert.equal(merged.farm.groceries.tomato, 2);
  assert.equal(merged.farm.groceries.carrot, 1);
  assert.equal(merged.garden.produce.herb, 1);
});

test("the meal follows the matching accepted receipt, including after a later recipe", () => {
  const base = createDefaultSave("Guest");
  const run = RECIPES.practice.steps.reduce(
    answerRecipe,
    beginRecipe(base.cooking, "practice"),
  );
  const guest = finishRecipe(base, run);
  const pending = finishRecipe(base, { ...run, accountPending: true });
  assert.equal(recipeMealReady(base.cooking, run.id), false);
  assert.equal(recipeMealReady(guest.cooking, run.id), true);
  assert.equal(recipeMealReady(pending.cooking, run.id), false);
  const next = RECIPES.practice.steps.reduce(
    answerRecipe,
    beginRecipe(pending.cooking, "practice"),
  );
  const later = finishRecipe(pending, { ...next, accountPending: true });
  const confirmed = {
    ...later.cooking,
    history: confirmEveryReceipt(later.cooking.history),
  };
  assert.equal(recipeMealReady(confirmed, run.id), true);
  assert.equal(recipeMealReady(confirmed, "other-run"), false);
});

test("reconciling an unmatched cloud recipe spends its ingredients only once", () => {
  const pantry = createDefaultSave("Guest");
  pantry.farm.groceries.tomato = 1;
  pantry.garden.produce.tomato = 2;
  pantry.garden.produce.herb = 2;
  const run = RECIPES["tomato-salad"].steps.reduce(
    answerRecipe,
    beginRecipe(pantry.cooking, "tomato-salad"),
  );
  const cloud = finishRecipe(pantry, run);
  assert.equal(missingCookingRuns(cloud.cooking, pantry.cooking), true);
  assert.equal(missingCookingRuns(cloud.cooking, cloud.cooking), false);
  const replayed = subtractCookingRuns(pantry, cloud.cooking, pantry.cooking);
  assert.deepEqual(replayed.farm.groceries, cloud.farm.groceries);
  assert.deepEqual(replayed.garden.produce, cloud.garden.produce);
  assert.deepEqual(
    subtractCookingRuns(cloud, cloud.cooking, cloud.cooking),
    cloud,
  );
});
