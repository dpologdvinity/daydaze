// Unified collection catalog: existing save evidence, bounded metadata and
// one-time rewards for additional hobby sets.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CITY_FINDS } from "../city/events/finds.ts";
import { CRAFT_IDS } from "../hobbies/crafting.ts";
import { RECIPE_IDS } from "../hobbies/cooking.ts";
import {
  adoptStoredSave,
  createDefaultSave,
  loadSave,
  serializeSave,
} from "../save.ts";
import { RECORD_IDS } from "./records.ts";
import { catalogEntries, catalogGoals } from "./collectionCatalog.ts";
import { claimHobbySet, cleanSets, CLOSET_SETS } from "./collections.ts";

test("catalog projects existing discoveries with stable namespaced ids and clues", () => {
  const find = CITY_FINDS[0];
  const state = {
    ...createDefaultSave("Catalog"),
    finds: [find.id, "unknown"],
    donations: [`city:${find.id}`],
    visited: ["karaoke" as const],
    wardrobe: [...CLOSET_SETS[0].items],
    bests: { bowling: 300 },
  };
  const entries = catalogEntries(state, false);
  assert.equal(new Set(entries.map((entry) => entry.id)).size, entries.length);
  assert.equal(
    entries.filter((entry) => entry.category === "City finds").length,
    CITY_FINDS.length,
  );
  assert.equal(
    entries.find((entry) => entry.id === `city:${find.id}`)?.provenance,
    "Donated to the museum",
  );
  assert.equal(
    entries.find((entry) => entry.id === "place:karaoke")?.provenance,
    "Visited",
  );
  assert.equal(
    entries.find((entry) => entry.id === "sticker:bowling")?.provenance,
    "Grade S",
  );
  assert.equal(
    entries.find((entry) => entry.id === `wardrobe:${CLOSET_SETS[0].items[0]}`)
      ?.provenance,
    "Owned",
  );
  assert.ok(
    entries.every(
      (entry) => entry.hint && entry.source && entry.criteria && entry.method,
    ),
  );
  assert.ok(!entries.some((entry) => entry.id === "place:green-haze"));
});

test("craft and recipe journals feed the same catalog and goals without new inventory", () => {
  const state = createDefaultSave("Catalog");
  const craft = CRAFT_IDS[0];
  const recipe = RECIPE_IDS[0];
  state.crafts = {
    ...state.crafts,
    records: { [craft]: { crafted: 1, owned: 0, best: 80 } },
  };
  state.cooking = {
    ...state.cooking,
    records: { [recipe]: { completed: 2, best: 90 } },
  };
  const entries = catalogEntries(state, false);
  assert.equal(
    entries.find((entry) => entry.id === `craft:${craft}`)?.provenance,
    "Crafted 1 · Best 80",
  );
  assert.equal(
    entries.find((entry) => entry.id === `recipe:${recipe}`)?.provenance,
    "Cooked 2 · Best 90",
  );
  assert.ok(
    catalogGoals(state).some(
      (goal) => goal.id === "craft-collection" && goal.owned === 1,
    ),
  );
  assert.ok(
    catalogGoals(state).some(
      (goal) => goal.id === "recipe-collection" && goal.owned === 1,
    ),
  );
});

test("a hobby goal is claimable once when every journal entry is discovered", () => {
  const state = createDefaultSave("Catalog");
  assert.deepEqual(claimHobbySet(state, "craft-collection"), {
    ok: false,
    reason: "incomplete",
  });
  assert.deepEqual(claimHobbySet(state, "unknown"), {
    ok: false,
    reason: "unknown",
  });
  for (const id of CRAFT_IDS)
    state.crafts.records[id] = { crafted: 1, owned: 0, best: 95 };
  const result = claimHobbySet(state, "craft-collection");
  assert.ok(result.ok);
  assert.ok(result.coins > state.coins);
  assert.deepEqual(cleanSets([...result.sets, "bad", ...result.sets]), [
    "craft-collection",
  ]);
  assert.deepEqual(claimHobbySet({ ...state, ...result }, "craft-collection"), {
    ok: false,
    reason: "claimed",
  });
});

test("legacy record and restoration saves produce new catalog entries and durable goals", () => {
  const state = createDefaultSave("Catalog");
  state.records = [...RECORD_IDS];
  state.restoration = {
    stage: "finished",
    finish: "walnut",
    source: "Thrift Temple",
    acquiredAt: 0,
    finishedAt: 1000,
  };
  state.cabinetRestoration = { stage: "finished", finish: "natural" };
  const loaded = loadSave(serializeSave(state), "Catalog");
  const entries = catalogEntries(loaded, false);
  assert.equal(
    entries.find((entry) => entry.id === `record:${RECORD_IDS[0]}`)?.provenance,
    "Owned",
  );
  assert.match(
    entries.find((entry) => entry.id === "restoration:table")?.provenance ?? "",
    /Thrift Temple/,
  );
  assert.equal(
    entries.find((entry) => entry.id === "restoration:cabinet")?.provenance,
    "natural",
  );
  assert.ok(
    catalogGoals(loaded).find((goal) => goal.id === "record-collection")
      ?.complete,
  );
  assert.ok(
    catalogGoals(loaded).find((goal) => goal.id === "antique-collection")
      ?.complete,
  );
  const result = claimHobbySet(loaded, "record-collection");
  assert.ok(result.ok);
  const saved = { ...loaded, coins: result.coins, sets: result.sets };
  const reloaded = loadSave(serializeSave(saved), "Catalog");
  assert.equal(reloaded.coins, result.coins);
  assert.deepEqual(claimHobbySet(reloaded, "record-collection"), {
    ok: false,
    reason: "claimed",
  });
});

test("guest tabs merge distinct goal claims and never pay the same receipt twice", () => {
  const base = createDefaultSave("Catalog");
  base.records = [...RECORD_IDS];
  for (const id of CRAFT_IDS)
    base.crafts.records[id] = { crafted: 1, owned: 1, best: 95 };
  const records = claimHobbySet(base, "record-collection");
  const crafts = claimHobbySet(base, "craft-collection");
  assert.ok(records.ok && crafts.ok);
  const left = { ...base, coins: records.coins, sets: records.sets };
  const right = { ...base, coins: crafts.coins, sets: crafts.sets };
  const merged = adoptStoredSave(left, serializeSave(right), "Catalog", true);
  assert.ok(merged);
  assert.equal(merged.coins, base.coins + 180);
  assert.deepEqual(
    new Set(merged.sets),
    new Set(["record-collection", "craft-collection"]),
  );
  const repeated = adoptStoredSave(
    left,
    serializeSave({ ...left, visited: ["city"] }),
    "Catalog",
    true,
  );
  assert.equal(repeated?.coins, records.coins);
});
