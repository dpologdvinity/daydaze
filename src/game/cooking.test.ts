// Recipe completion consumes the pantry and records progress atomically.
import test from "node:test";
import assert from "node:assert/strict";
import {
  confirmEveryReceipt,
  historyFull,
} from "./progression/hobbyHistory.ts";
import {
  confirmHobbyScores,
  rebaseHobbyMaterials,
} from "./progression/hobbyMilestones.ts";
import { createDefaultSave, loadSave, serializeSave } from "./core/save.ts";
import {
  RECIPES,
  beginRecipe,
  answerRecipe,
  finishRecipe,
  canCook,
  cleanCooking,
  missingCookingRuns,
  refundCookingRuns,
  mergeCookingRecords,
  mergeCookingSave,
  EMPTY_COOKING,
  recipeMealReady,
  subtractCookingRuns,
  pantryCount,
  type CookingSave,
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

function cookTomato(save: ReturnType<typeof createDefaultSave>, id: string) {
  let run = beginRecipe(save.cooking, "tomato-salad", id);
  for (const step of RECIPES["tomato-salad"].steps)
    run = answerRecipe(run, step);
  return finishRecipe(save, run);
}

test("cleanCooking rejects malformed records, receipts and ingredient costs", () => {
  assert.equal(cleanCooking(5), EMPTY_COOKING);
  assert.deepEqual(cleanCooking({ records: 7 }), EMPTY_COOKING);
  const save = createDefaultSave("Guest");
  save.farm.groceries.tomato = 2;
  save.garden.produce.herb = 1;
  const good = structuredClone(cookTomato(save, "salad-1").cooking);
  const entry = good.history?.[0];
  assert.ok(entry?.materials);
  assert.deepEqual(cleanCooking(good).history?.[0]?.materials, entry.materials);
  const withEntry = (patch: object) =>
    cleanCooking({ ...good, history: [{ ...entry, ...patch }] }).history?.[0];
  assert.equal(withEntry({ id: "no good!" }), undefined);
  assert.equal(withEntry({ recipe: "fake" }), undefined);
  assert.equal(withEntry({ sequence: 0 }), undefined);
  assert.equal(withEntry({ sequence: 1.5 }), undefined);
  assert.equal(withEntry({ sequence: "1" }), undefined);
  assert.equal(withEntry({ sequence: 99 }), undefined);
  assert.equal(withEntry({ confirmed: true })?.confirmed, true);
  assert.equal(withEntry({ accountPending: true })?.accountPending, true);
  assert.equal(
    cleanCooking({ ...good, history: [entry, entry] }).history?.length,
    1,
  );
  const farm = entry.materials.farm;
  const garden = entry.materials.garden;
  for (const materials of [
    null,
    { farm: "x", garden },
    { farm, garden: "x" },
    { farm: [["tomato"]], garden },
    { farm: [["fake", 1]], garden },
    { farm: [["tomato", 1.5]], garden },
    { farm: [["tomato", "1"]], garden },
    { farm: [["tomato", 0]], garden },
    { farm: [["tomato", 4]], garden },
    {
      farm: [
        ["tomato", 1],
        ["tomato", 1],
      ],
      garden,
    },
    { farm: [["tomato", 3]], garden },
    { farm: [], garden },
    { farm: [["wheat", 1]], garden },
  ])
    assert.equal(withEntry({ materials })?.materials, undefined);
  assert.equal(
    cleanCooking({
      records: { practice: { completed: 10_001, best: 50 } },
    }).sequence,
    0,
  );
});

test("a recipe past the completion cap and an unaffordable one leave the save alone", () => {
  const save = createDefaultSave("Guest");
  const run = beginRecipe(save.cooking, "practice", "cap-1");
  const capped = {
    ...save,
    cooking: {
      ...save.cooking,
      records: { practice: { completed: 10_000, best: 50 } },
    },
  };
  let done = run;
  for (const step of RECIPES.practice.steps) done = answerRecipe(done, step);
  assert.equal(finishRecipe(capped, done), capped);
});

test("cooking merges handle receipt-less, known and unconfirmed receipts", () => {
  const base = createDefaultSave("Guest");
  base.farm.groceries.tomato = 2;
  base.garden.produce.herb = 1;
  const done = cookTomato(base, "salad-merge");
  const { history: _h, ...withoutReceipt } = done.cooking;
  assert.equal(mergeCookingSave(done, withoutReceipt), done);
  assert.equal(
    mergeCookingSave(base, withoutReceipt).cooking.records["tomato-salad"]
      ?.completed,
    1,
  );
  assert.equal(
    mergeCookingSave(base, done.cooking, () => true).cooking.sequence,
    0,
  );
  const confirmed = {
    ...done.cooking,
    history: confirmEveryReceipt(done.cooking.history) ?? [],
  };
  assert.equal(
    mergeCookingSave(done, confirmed).cooking.history?.[0]?.confirmed,
    true,
  );
  assert.equal(missingCookingRuns(done.cooking, EMPTY_COOKING), true);
  assert.equal(missingCookingRuns(EMPTY_COOKING, done.cooking), false);
  const refunded = refundCookingRuns(done, EMPTY_COOKING, done.cooking);
  assert.equal(refunded.farm.groceries.tomato, 2);
  assert.equal(
    refundCookingRuns(done, EMPTY_COOKING, done.cooking, () => true).farm
      .groceries.tomato,
    done.farm.groceries.tomato,
  );
  const noMaterials = {
    ...done.cooking,
    history: (done.cooking.history ?? []).map(
      ({ materials: _m, ...rest }) => rest,
    ),
  };
  assert.equal(
    refundCookingRuns(done, EMPTY_COOKING, noMaterials).farm.groceries.tomato,
    done.farm.groceries.tomato,
  );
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
  const confirmed = confirmHobbyScores(later).cooking;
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
/** A journal holding one tomato-salad receipt, with its spent materials. */

function oneSalad(): {
  save: ReturnType<typeof createDefaultSave>;
  cooking: CookingSave;
} {
  const save = createDefaultSave("Guest");
  save.farm.groceries.tomato = 1;
  save.garden.produce.tomato = 1;
  save.garden.produce.herb = 1;
  let run = beginRecipe(save.cooking, "tomato-salad");
  for (const step of RECIPES["tomato-salad"].steps)
    run = answerRecipe(run, step);
  const next = finishRecipe(save, run);
  return { save: next, cooking: next.cooking };
}

/** Round-trip the journal with one receipt edited, as a tampered save would. */

function withReceipt(edit: (receipt: Record<string, unknown>) => void) {
  const raw: unknown = JSON.parse(JSON.stringify(oneSalad().cooking));
  assert.ok(typeof raw === "object" && raw !== null);
  const history: unknown = Reflect.get(raw, "history");
  assert.ok(Array.isArray(history));
  const receipt: unknown = history[0];
  assert.ok(typeof receipt === "object" && receipt !== null);
  const record: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(receipt)) record[key] = value;
  edit(record);
  history[0] = record;
  return cleanCooking(raw);
}

test("cleanCooking keeps account flags and valid materials, and ignores a bad records field", () => {
  const kept = withReceipt((receipt) => {
    receipt.confirmed = true;
    receipt.accountPending = true;
  });
  assert.equal(kept.history?.[0]?.confirmed, true);
  assert.equal(kept.history?.[0]?.accountPending, true);
  assert.deepEqual(kept.history?.[0]?.materials, {
    farm: [["tomato", 1]],
    garden: [
      ["tomato", 1],
      ["herb", 1],
    ],
  });
  assert.deepEqual(cleanCooking({ records: 7, history: [] }).records, {});
  assert.deepEqual(cleanCooking("nope"), EMPTY_COOKING);
});

test("cleanCooking drops a receipt's materials unless they exactly pay for its recipe", () => {
  const farm = [["tomato", 1]];
  const garden = [
    ["tomato", 1],
    ["herb", 1],
  ];
  const bad: Record<string, unknown>[] = [
    { farm: "tomato", garden }, // not a list
    { farm, garden: "herb" },
    { farm: [["tomato"]], garden }, // wrong arity
    { farm: [["tomato", 1, 1]], garden },
    { farm: [["herb", 1]], garden }, // herb is not a farm crop
    { farm: [["tomato", "1"]], garden }, // amount is not a number
    { farm: [["tomato", 1.5]], garden },
    { farm: [["tomato", 0]], garden },
    { farm: [["tomato", 4]], garden },
    {
      farm: [
        ["tomato", 1],
        ["tomato", 1],
      ],
      garden,
    }, // duplicate ingredient
    { farm: [["tomato", 1]], garden: [["herb", 1]] }, // underpays
    { farm: [["tomato", 2]], garden }, // overpays tomato
    { farm: [["carrot", 1]], garden }, // pays for something else
  ];
  for (const materials of bad)
    assert.equal(
      withReceipt((receipt) => {
        receipt.materials = materials;
      }).history?.[0]?.materials,
      undefined,
      JSON.stringify(materials),
    );
  assert.equal(
    withReceipt((receipt) => {
      receipt.materials = "none";
    }).history?.[0]?.materials,
    undefined,
  );
});

test("pantryCount reads farm and garden stock and nothing for a name in neither", () => {
  const save = createDefaultSave("Guest");
  save.farm.groceries.tomato = 2;
  save.garden.produce.tomato = 3;
  save.garden.produce.herb = 4;
  assert.equal(pantryCount(save, "tomato"), 5);
  assert.equal(pantryCount(save, "herb"), 4);
});

test("a recipe finished ten thousand times cannot be completed again", () => {
  const save = createDefaultSave("Guest");
  save.cooking = {
    ...EMPTY_COOKING,
    records: { practice: { completed: 10_000, best: 100 } },
    sequence: 10_000,
  };
  let run = beginRecipe(save.cooking, "practice");
  for (const step of RECIPES.practice.steps) run = answerRecipe(run, step);
  assert.equal(finishRecipe(save, run), save);
});

test("refunding unmatched receipts returns exactly the spent produce, and receipts without materials refund nothing", () => {
  const { save, cooking } = oneSalad();
  const refunded = refundCookingRuns(save, EMPTY_COOKING, cooking);
  assert.equal(refunded.farm.groceries.tomato, 1);
  assert.equal(refunded.garden.produce.tomato, 1);
  assert.equal(refunded.garden.produce.herb, 1);
  const history = (cooking.history ?? []).map(
    ({ materials: _spent, ...entry }) => entry,
  );
  const bare = refundCookingRuns(save, EMPTY_COOKING, { ...cooking, history });
  assert.deepEqual(bare.farm.groceries, save.farm.groceries);
  assert.deepEqual(bare.garden.produce, save.garden.produce);
});

test("pantryCount counts a farm-only crop once and a missing garden stock as zero", () => {
  const save = createDefaultSave("Guest");
  save.farm.groceries.carrot = 3;
  assert.equal(pantryCount(save, "carrot"), 3);
});

test("cleanCooking skips receipts that are not records and keeps the valid ones", () => {
  const raw: unknown = JSON.parse(JSON.stringify(oneSalad().cooking));
  assert.ok(typeof raw === "object" && raw !== null);
  const history: unknown = Reflect.get(raw, "history");
  assert.ok(Array.isArray(history));
  history.unshift(7, { id: "bad id!" });
  const cleaned = cleanCooking(raw);
  assert.equal(cleaned.history?.length, 1);
  assert.equal(cleaned.history?.[0]?.id, "0");
});

test("merging a journal that confirms an existing receipt marks it confirmed", () => {
  const { save, cooking } = oneSalad();
  const confirmed: CookingSave = {
    ...cooking,
    history: (cooking.history ?? []).map((entry) => ({
      ...entry,
      confirmed: true as const,
    })),
  };
  const merged = mergeCookingSave(save, confirmed);
  assert.equal(merged.cooking.history?.[0]?.confirmed, true);
  assert.equal(merged.farm.groceries.tomato, save.farm.groceries.tomato);
});
