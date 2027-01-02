// Bakery commissions use bounded decoration presets, timed skill and the
// existing pantry/recipe receipt. Cancelling or retrying cannot spend twice.
import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultSave, loadSave, serializeSave } from "../save.ts";
import {
  cleanCakeDesign,
  CAKE_RECIPE_IDS,
  DEFAULT_CAKE_DESIGN,
} from "./cakeDesign.ts";
import {
  CAKE_ORDERS,
  startCake,
  advanceCake,
  finishCake,
  cakeMatch,
  timingWindow,
} from "./cakeBaking.ts";
import { finishRecipe, mergeCookingSave, recipeMealReady } from "./cooking.ts";

const fresh = () => {
  const save = structuredClone(createDefaultSave("Mango"));
  save.farm.groceries.carrot = 5;
  save.farm.groceries.wheat = 5;
  save.farm.groceries.corn = 5;
  save.garden.produce.strawberry = 5;
  return save;
};

test("every commission can be decorated to its order, with a matching recipe receipt", () => {
  for (const recipe of CAKE_RECIPE_IDS) {
    const save = fresh();
    const design = CAKE_ORDERS[recipe].design;
    const run = startCake(save, recipe, "cake", 1000);
    assert.ok(run);
    assert.equal(run.stage, "mix");
    const mixed = advanceCake(run, "mix", 1000 + timingWindow("mix").min);
    assert.equal(mixed.stage, "bake");
    assert.equal(advanceCake(mixed, "mix", 3000), mixed);
    const baked = advanceCake(
      mixed,
      "bake",
      mixed.startedAt + timingWindow("bake").max,
    );
    assert.equal(baked.stage, "decorate");
    assert.equal(advanceCake(baked, "bake", 5000), baked);
    const complete = finishCake(baked, design);
    assert.ok(complete);
    assert.equal(complete.score, 100);
    assert.equal(cakeMatch(recipe, design), 5);
    assert.deepEqual(complete.design, design);
    const result = finishRecipe(save, complete);
    assert.notEqual(result, save);
    assert.deepEqual(result.cooking.records[recipe], {
      completed: 1,
      best: 100,
    });
    assert.deepEqual(result.cooking.last?.design, design);
    assert.equal(recipeMealReady(result.cooking, "cake"), true);
    assert.equal(finishRecipe(result, complete), result);
    const reload = loadSave(serializeSave(result), "Mango");
    assert.deepEqual(reload.cooking.last?.design, design);
    assert.deepEqual(reload.cooking.history?.[0]?.design, design);
    const merged = mergeCookingSave(save, result.cooking);
    assert.deepEqual(merged.cooking.last?.design, design);
    assert.equal(mergeCookingSave(merged, result.cooking), merged);
  }
});

test("timing mistakes and order mismatch reduce quality; invalid or incomplete work is refused", () => {
  const save = fresh();
  const run = startCake(save, "cake-carrot", "cake", 0);
  assert.ok(run);
  assert.equal(finishCake(run, DEFAULT_CAKE_DESIGN), null);
  const mixed = advanceCake(run, "mix", 100);
  const baked = advanceCake(mixed, "bake", 100 + timingWindow("bake").max + 1);
  const wrong = finishCake(baked, DEFAULT_CAKE_DESIGN);
  assert.ok(wrong);
  assert.equal(wrong.score, 0);
  assert.ok(cakeMatch("cake-carrot", DEFAULT_CAKE_DESIGN) < 5);
  assert.equal(
    finishCake(baked, { ...DEFAULT_CAKE_DESIGN, shape: "untrusted" }),
    null,
  );
  const matched = finishCake(baked, CAKE_ORDERS["cake-carrot"].design);
  assert.ok(matched);
  assert.equal(matched.score, 50);
  assert.equal(
    startCake(createDefaultSave("Guest"), "cake-carrot", "cake", 0),
    null,
  );
  assert.equal(startCake(save, "cake-carrot", "cake", Number.NaN), null);
  assert.equal(advanceCake(run, "mix", Number.NaN), run);
  const { design: _design, ...withoutDesign } = matched;
  assert.equal(finishRecipe(save, withoutDesign), save);
});

test("save cleaning rejects malformed cake designs and does not attach them to home recipes", () => {
  for (const invalid of [
    null,
    [],
    {},
    { ...DEFAULT_CAKE_DESIGN, shape: "triangle" },
    { ...DEFAULT_CAKE_DESIGN, frosting: "unknown" },
    { ...DEFAULT_CAKE_DESIGN, piping: "unknown" },
    { ...DEFAULT_CAKE_DESIGN, topping: "unknown" },
    { ...DEFAULT_CAKE_DESIGN, layers: "four" },
  ])
    assert.equal(cleanCakeDesign(invalid), undefined);
  assert.deepEqual(
    cleanCakeDesign({ ...DEFAULT_CAKE_DESIGN, unused: "drop" }),
    DEFAULT_CAKE_DESIGN,
  );
  const save = fresh();
  const run = startCake(save, "cake-berry", "cake", 0);
  assert.ok(run);
  const mixed = advanceCake(run, "mix", timingWindow("mix").min);
  const baked = advanceCake(
    mixed,
    "bake",
    mixed.startedAt + timingWindow("bake").min,
  );
  const complete = finishCake(baked, CAKE_ORDERS["cake-berry"].design);
  assert.ok(complete);
  const done = finishRecipe(save, complete);
  const history = done.cooking.history?.map((receipt) => ({
    ...receipt,
    design: { ...DEFAULT_CAKE_DESIGN, layers: "four" },
  }));
  const reloaded = loadSave(
    JSON.stringify({
      ...done,
      cooking: {
        ...done.cooking,
        history,
        last: { ...done.cooking.last, design: "invalid" },
      },
    }),
    "Mango",
  );
  assert.equal(reloaded.cooking.history?.length ?? 0, 0);
  assert.equal(reloaded.cooking.last?.design, undefined);
});

test("each individual order detail can cost its component while skill is preserved", () => {
  const run = startCake(fresh(), "cake-berry", "score", 0);
  assert.ok(run);
  const mixed = advanceCake(run, "mix", timingWindow("mix").max);
  const baked = advanceCake(
    mixed,
    "bake",
    mixed.startedAt + timingWindow("bake").min,
  );
  const wanted = CAKE_ORDERS["cake-berry"].design;
  for (const design of [
    { ...wanted, shape: "square" },
    { ...wanted, layers: "one" },
    { ...wanted, frosting: "vanilla" },
    { ...wanted, piping: "swirls" },
    { ...wanted, topping: "none" },
  ]) {
    const valid = cleanCakeDesign(design);
    assert.ok(valid);
    assert.equal(cakeMatch("cake-berry", valid), 4);
    assert.equal(finishCake(baked, valid)?.score, 75);
  }
  const both = cleanCakeDesign({ ...wanted, layers: "one", topping: "none" });
  assert.ok(both);
  assert.equal(finishCake(baked, both)?.score, 50);
  const home = finishRecipe(fresh(), {
    id: "practice",
    recipe: "practice",
    step: 4,
    score: 100,
    sequence: 0,
    design: wanted,
  });
  assert.equal(home.cooking.last?.design, undefined);
  assert.equal(home.cooking.history?.[0]?.design, undefined);
  assert.equal(cleanCakeDesign([]), undefined);
});
