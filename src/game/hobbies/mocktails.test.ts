// Alcohol-free recipe and contest progression, including invalid saves and deadlines.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_RECIPE,
  cleanRecipe,
  recipeKey,
  recipeName,
  cleanMocktailJournal,
  saveSignature,
  mergeMocktailJournals,
  startMixology,
  serveOrder,
  orderFor,
  scoreRecipe,
  recordContest,
  CONTEST_MS,
} from "./mocktails.ts";

test("whole recipes use only stocked ingredients and original alcohol-free names", () => {
  assert.deepEqual(cleanRecipe(DEFAULT_RECIPE), DEFAULT_RECIPE);
  assert.equal(cleanRecipe({ ...DEFAULT_RECIPE, fruit: "rum" }), undefined);
  assert.equal(cleanRecipe(null), undefined);
  assert.equal(recipeName(DEFAULT_RECIPE), "Citrus Sparkling Mint");
  assert.notEqual(
    recipeKey({ ...DEFAULT_RECIPE, glass: "coupe" }),
    recipeKey(DEFAULT_RECIPE),
  );
});
test("signature book deduplicates, validates and merges bounded recipes", () => {
  const a = saveSignature(undefined, DEFAULT_RECIPE);
  assert.equal(saveSignature(a, DEFAULT_RECIPE), a);
  const b = saveSignature(undefined, { ...DEFAULT_RECIPE, fruit: "berry" });
  const merged = mergeMocktailJournals(a, b);
  assert.equal(merged?.recipes.length, 2);
  assert.equal(mergeMocktailJournals(a, undefined), a);
  assert.equal(mergeMocktailJournals(undefined, b), b);
  assert.equal(cleanMocktailJournal(null), undefined);
  assert.deepEqual(
    cleanMocktailJournal({
      recipes: [null, DEFAULT_RECIPE, DEFAULT_RECIPE],
      best: 999,
    }),
    a,
  );
  assert.deepEqual(cleanMocktailJournal({ recipes: [], best: 0 }), {
    recipes: [],
    best: 0,
  });
});
test("three timed orders consume one serving each; balance and presentation score independently", () => {
  let run = startMixology(1000, 0);
  const target = orderFor(run);
  assert.ok(target);
  assert.equal(scoreRecipe(target, target), 100);
  assert.equal(
    scoreRecipe(
      {
        ...target,
        fruit: target.fruit === "berry" ? "citrus" : "berry",
        glass: target.glass === "coupe" ? "highball" : "coupe",
      },
      target,
    ),
    65,
  );
  assert.equal(serveOrder(run, target, 999), run);
  assert.equal(serveOrder(run, target, 1000 + CONTEST_MS), run);
  for (let i = 0; i < 3; i++) {
    const order = orderFor(run);
    assert.ok(order);
    run = serveOrder(run, order, 1001 + i);
  }
  assert.equal(orderFor(run), undefined);
  assert.equal(serveOrder(run, target, 1005), run);
  const journal = recordContest(undefined, run);
  assert.equal(journal?.best, 300);
  assert.equal(recordContest(journal, run), journal);
  assert.equal(recordContest(journal, startMixology(0, 1)), journal);
  assert.notDeepEqual(orderFor(startMixology(0, 1)), target);
});

test("all invalid ingredient fields, bounded book and best-score merge", () => {
  for (const field of Object.keys(DEFAULT_RECIPE)) {
    assert.equal(
      cleanRecipe({ ...DEFAULT_RECIPE, [field]: "invalid" }),
      undefined,
    );
  }
  assert.equal(cleanMocktailJournal({ recipes: "bad" }), undefined);
  let full = saveSignature(undefined, DEFAULT_RECIPE);
  for (const fruit of ["citrus", "berry", "mango"] as const) {
    for (const soda of ["sparkling", "ginger", "tonic"] as const) {
      for (const glass of ["highball", "coupe", "tumbler"] as const) {
        full = saveSignature(full, { ...DEFAULT_RECIPE, fruit, soda, glass });
      }
    }
  }
  assert.equal(full.recipes.length, 12);
  assert.equal(cleanMocktailJournal(full)?.recipes.length, 12);
  assert.equal(mergeMocktailJournals(full, { ...full, best: 250 })?.best, 250);
  assert.equal(mergeMocktailJournals(full, full), full);
  assert.equal(
    recordContest(undefined, { ...startMixology(0, 0), scores: [0, 0, 0] }),
    undefined,
  );
  const order = DEFAULT_RECIPE;
  assert.equal(
    scoreRecipe(
      {
        fruit: "berry",
        soda: "ginger",
        syrup: "vanilla",
        garnish: "lime",
        glass: "coupe",
        technique: "shake",
      },
      order,
    ),
    0,
  );
});

test("saved signatures and contest best pay each shared milestone exactly once", async () => {
  const { createDefaultSave, loadSave, serializeSave } =
    await import("../save.ts");
  const { payHobbyMilestones } = await import("../progression/hobbyRewards.ts");
  const { mergeHobbyRecords } =
    await import("../progression/hobbyMilestones.ts");
  const before = createDefaultSave("Mixologist");
  let mocktails = saveSignature(undefined, DEFAULT_RECIPE);
  mocktails = saveSignature(mocktails, { ...DEFAULT_RECIPE, fruit: "berry" });
  mocktails = saveSignature(mocktails, { ...DEFAULT_RECIPE, fruit: "mango" });
  mocktails = { ...mocktails, best: 300 };
  const loaded = loadSave(
    serializeSave({ ...before, mocktails }),
    "Mixologist",
  );
  assert.deepEqual(loaded.mocktails, mocktails);
  const merged = mergeHobbyRecords(before, loaded);
  assert.deepEqual(merged.mocktails, mocktails);
  const paid = payHobbyMilestones(merged);
  assert.deepEqual(paid.progression.hobbies, [
    "mocktails:signature",
    "mocktails:contest",
  ]);
  assert.equal(paid.progression.xp.hustle, 60);
  assert.equal(payHobbyMilestones(paid), paid);
  assert.equal(
    loadSave(serializeSave(before), "Mixologist").mocktails,
    undefined,
  );
});
