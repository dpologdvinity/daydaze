// Recipe completion consumes the pantry and records progress atomically.
import test from "node:test";
import assert from "node:assert/strict";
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
