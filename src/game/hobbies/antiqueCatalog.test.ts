// Rotating antique stock and appraisal stages are bounded, retryable and
// compatible with the old independent furniture restoration saves.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ANTIQUES,
  ANTIQUE_IDS,
  antiqueStock,
  appraiseAntique,
  advanceAntique,
  cleanAntiqueJournal,
  mergeAntiqueJournals,
  antiqueRecipeFor,
  antiqueRecipe,
  isAntiqueRecipe,
} from "./antiqueCatalog.ts";

test("two of three finds rotate daily and every find returns", () => {
  const seen = new Set<string>();
  for (let day = 0; day < 3; day++) {
    const stock = antiqueStock(day);
    assert.equal(stock.length, 2);
    for (const id of stock) seen.add(id);
    assert.deepEqual(antiqueStock(day + 3), stock);
  }
  assert.equal(seen.size, ANTIQUE_IDS.length);
  assert.deepEqual(antiqueStock(NaN), []);
  assert.deepEqual(antiqueStock(-1), []);
});

test("appraisal feedback and acquisition use the current stock, then prepare at home", () => {
  const id = antiqueStock(0)[0];
  assert.ok(id);
  const definition = ANTIQUES[id];
  const wrong = appraiseAntique(undefined, id, 1 - definition.correct, 0);
  assert.equal(wrong.journal, undefined);
  assert.match(wrong.feedback, /Review/);
  const good = appraiseAntique(undefined, id, definition.correct, 0);
  assert.equal(good.journal?.stages[id], "appraised");
  assert.match(good.feedback, /Correct/);
  assert.equal(
    appraiseAntique(good.journal, id, definition.correct, 0).journal,
    good.journal,
  );
  const absent = [0, 1, 2].find((day) => !antiqueStock(day).includes(id));
  assert.notEqual(absent, undefined);
  assert.equal(
    appraiseAntique(undefined, id, definition.correct, absent ?? 0).journal,
    undefined,
  );
  assert.equal(
    advanceAntique(good.journal, id, "acquire", absent ?? 0),
    good.journal,
  );
  const owned = advanceAntique(good.journal, id, "acquire", 0);
  assert.equal(owned?.stages[id], "acquired");
  assert.equal(advanceAntique(owned, id, "acquire", 0), owned);
  assert.equal(advanceAntique(owned, id, "prepare", 0), owned);
  const cleaned = advanceAntique(owned, id, "clean", 0);
  assert.equal(cleaned?.stages[id], "cleaned");
  const prepared = advanceAntique(cleaned, id, "prepare", 0);
  assert.equal(prepared?.stages[id], "prepared");
  assert.equal(advanceAntique(prepared, id, "prepare", 0), prepared);
});

test("known recipes map to each project's two distinct techniques", () => {
  for (const id of ANTIQUE_IDS)
    for (const finish of ["conserve", "refinish"] as const) {
      const recipe = antiqueRecipeFor(id, finish);
      assert.ok(isAntiqueRecipe(recipe));
      assert.deepEqual(antiqueRecipe(recipe), { id, finish });
    }
  assert.equal(isAntiqueRecipe("paper-star"), false);
  assert.equal(antiqueRecipe("unknown"), null);
});

test("journal cleaning and merging keep only known bounded stages and claims", () => {
  assert.equal(cleanAntiqueJournal(null), undefined);
  const a = cleanAntiqueJournal({
    stages: { box: "acquired", lamp: "bad", unknown: "prepared" },
    commissions: ["box", "box", "unknown"],
    display: "antique-box-conserve",
  });
  assert.deepEqual(a, {
    stages: { box: "acquired" },
    commissions: ["box"],
    display: "antique-box-conserve",
  });
  const b = cleanAntiqueJournal({
    stages: { box: "prepared", lamp: "cleaned" },
    commissions: ["lamp"],
    display: "antique-lamp-conserve",
  });
  const merged = mergeAntiqueJournals(a, b);
  assert.deepEqual(merged, {
    stages: { box: "prepared", lamp: "cleaned" },
    commissions: ["box", "lamp"],
    display: "antique-box-conserve",
  });
  assert.equal(mergeAntiqueJournals(merged, a), merged);
  assert.equal(mergeAntiqueJournals(undefined, b), b);
  assert.equal(mergeAntiqueJournals(a, undefined), a);
  assert.deepEqual(cleanAntiqueJournal({}), { stages: {}, commissions: [] });
  assert.deepEqual(cleanAntiqueJournal({ display: "paper-star" }), {
    stages: {},
    commissions: [],
  });
});

test("display preferences follow the latest valid timestamp", () => {
  const base = cleanAntiqueJournal({
    display: "antique-box-conserve",
    displayAt: 10,
  });
  const later = cleanAntiqueJournal({
    display: "antique-lamp-conserve",
    displayAt: 20,
  });
  assert.equal(
    mergeAntiqueJournals(base, later)?.display,
    "antique-lamp-conserve",
  );
  assert.equal(mergeAntiqueJournals(later, base), later);
  assert.equal(
    cleanAntiqueJournal({ display: "antique-box-conserve", displayAt: -1 })
      ?.displayAt,
    undefined,
  );
  assert.equal(
    cleanAntiqueJournal({ display: "antique-box-conserve", displayAt: 1.2 })
      ?.displayAt,
    undefined,
  );
  assert.equal(
    cleanAntiqueJournal({ display: "antique-box-conserve", displayAt: 9e15 })
      ?.displayAt,
    undefined,
  );
});
