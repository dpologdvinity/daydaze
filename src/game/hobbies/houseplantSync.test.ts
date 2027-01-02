// Regression tests for atomic local updates and same-account cloud records.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createDefaultHouseplants,
  acquirePlant,
  takeCutting,
  potCutting,
  waterPlant,
} from "./houseplants.ts";
import {
  applyHouseplantChange,
  mergeHouseplants,
  ensureHouseplants,
} from "./houseplantSync.ts";
import {
  adoptStoredSave,
  createDefaultSave,
  loadSave,
  serializeSave,
} from "../save.ts";
import { payHobbyMilestones } from "../progression/hobbyRewards.ts";
import {
  mergeHobbyRecords,
  mergeHobbyUpload,
} from "../progression/hobbyMilestones.ts";
const NOW = 1_700_000_000_000;

test("starter starts once and survives reload; stale updates and purchases are atomic", () => {
  const before = createDefaultSave("Kai");
  const save = ensureHouseplants(before, NOW);
  assert.ok(save.houseplants);
  assert.equal(ensureHouseplants(save, NOW + 1000), save);
  const loaded = loadSave(serializeSave(save), "Kai");
  assert.equal(loaded.houseplants?.plants[0].plantedAt, NOW);
  const bought = acquirePlant(
    save.houseplants,
    "pothos",
    "glass",
    "shade",
    NOW + 100,
  );
  assert.ok(bought);
  const changed = applyHouseplantChange(
    save,
    save.houseplants,
    bought.state,
    bought.cost,
  );
  assert.notEqual(changed, save);
  assert.equal(changed.coins, save.coins - bought.cost);
  assert.equal(
    applyHouseplantChange(changed, save.houseplants, bought.state, bought.cost),
    changed,
  );
  const poor = { ...save, coins: 0 };
  assert.equal(
    applyHouseplantChange(poor, save.houseplants, bought.state, bought.cost),
    poor,
  );
  const other = {
    ...createDefaultSave("Other"),
    houseplants: createDefaultHouseplants(NOW),
  };
  assert.equal(
    applyHouseplantChange(other, save.houseplants, bought.state, 0),
    other,
  );
  assert.equal(
    applyHouseplantChange(save, save.houseplants, bought.state, -1),
    save,
  );
});

test("same-account stale upload cannot return spent cuttings or lose permanent records", () => {
  const seed = {
    ...createDefaultSave("Kai"),
    houseplants: createDefaultHouseplants(NOW),
  };
  const cut = takeCutting(seed.houseplants, "starter-monstera", NOW + 150000);
  assert.ok(cut);
  const potted = potCutting(
    cut.state,
    cut.cuttingId,
    "glass",
    "shade",
    NOW + 150001,
  );
  assert.ok(potted);
  const saved = { ...seed, houseplants: potted };
  const stale = { ...seed, houseplants: cut.state };
  const merge = mergeHobbyUpload(saved, stale, false);
  assert.equal(merge.houseplants?.plants.length, 2);
  assert.deepEqual(merge.houseplants?.cuttings, []);
  assert.ok(
    merge.houseplants?.propagationReceipts.includes("starter-monstera:s4"),
  );
  const other = waterPlant(seed.houseplants, "starter-monstera", NOW + 150000);
  assert.ok(other);
  const merged = mergeHobbyRecords(saved, { ...seed, houseplants: other });
  assert.ok(merged.houseplants?.journal.monstera?.rareDiscovered);
  assert.ok(merged.houseplants?.journal.monstera?.propagated);
  assert.equal(mergeHouseplants(potted, potted), potted);
  assert.equal(mergeHouseplants(undefined, potted), potted);
  assert.equal(mergeHouseplants(potted, undefined), potted);
});

test("concurrent records preserve distinct discoveries and receipts without replacing the chosen inventory", () => {
  const first = createDefaultHouseplants(NOW);
  const bought = acquirePlant(first, "pothos", "glass", "shade", NOW);
  assert.ok(bought);
  const cut = takeCutting(first, "starter-monstera", NOW + 150000);
  assert.ok(cut);
  const a = { ...bought.state, propagationReceipts: ["first"] };
  const b = { ...cut.state, propagationReceipts: ["second"] };
  const merged = mergeHouseplants(a, b);
  assert.ok(merged);
  assert.deepEqual(merged.plants, a.plants);
  assert.deepEqual(merged.propagationReceipts, ["first", "second"]);
  assert.ok(merged.journal.pothos?.discovered);
  assert.ok(merged.journal.monstera?.propagated);
  assert.equal(mergeHouseplants(merged, { ...merged }), merged);
  const reversed = mergeHouseplants(b, a);
  assert.ok(reversed?.journal.pothos?.discovered);
  const old = mergeHouseplants(first, { ...first });
  assert.equal(old, first);
});

test("show records merge once and milestone XP cannot pay again after stale upload", () => {
  const initial = createDefaultHouseplants(NOW);
  const a = {
    ...initial,
    showEntries: [
      {
        plantId: "a",
        species: "monstera" as const,
        pot: "glass" as const,
        rare: false,
        score: 75,
        enteredAt: NOW,
      },
    ],
  };
  const b = {
    ...initial,
    showEntries: [...a.showEntries, { ...a.showEntries[0], plantId: "b" }],
  };
  const merged = mergeHouseplants(a, b);
  assert.ok(merged);
  assert.deepEqual(
    merged.showEntries.map((entry) => entry.plantId),
    ["a", "b"],
  );
  const saved = payHobbyMilestones({
    ...createDefaultSave("Kai"),
    houseplants: merged,
  });
  const reconciled = mergeHobbyRecords(saved, { ...saved, houseplants: a });
  assert.equal(payHobbyMilestones(reconciled), reconciled);
  assert.equal(
    saved.progression.hobbies.filter((id) => id === "houseplant:show:first")
      .length,
    1,
  );
});

test("the starter timer and care progress cannot regress on same-profile reload or stale merges", () => {
  const old = createDefaultHouseplants(NOW);
  const late = createDefaultHouseplants(NOW + 30000);
  const merged = mergeHouseplants(late, old);
  assert.ok(merged);
  assert.equal(merged.plants[0].plantedAt, NOW);
  assert.equal(merged.plants[0].growthMs, 30000);
  assert.equal(merged.plants[0].wateredAt, NOW + 30000);
  const ready = waterPlant(old, "starter-monstera", NOW + 150000);
  assert.ok(ready);
  const joined = mergeHouseplants(late, ready);
  assert.ok(joined?.plants[0].rare);
  assert.equal(joined.plants[0].growthMs, 120000);
  const propagated = {
    ...old,
    plants: [{ ...old.plants[0], propagated: true as const }],
  };
  assert.equal(mergeHouseplants(old, propagated)?.plants[0].propagated, true);
});

test("cross-tab profile switch never merges another player's greenhouse", () => {
  const first = {
    ...createDefaultSave("Kai"),
    profileId: "profile-first",
    houseplants: createDefaultHouseplants(NOW),
  };
  const bought = acquirePlant(
    first.houseplants,
    "pothos",
    "glass",
    "shade",
    NOW,
  );
  assert.ok(bought);
  const second = {
    ...createDefaultSave("Kai"),
    profileId: "profile-second",
    houseplants: createDefaultHouseplants(NOW + 1),
  };
  const current = { ...first, houseplants: bought.state };
  const replaced = adoptStoredSave(current, serializeSave(second), "Kai");
  assert.equal(replaced?.houseplants?.plants.length, 1);
  assert.equal(replaced?.houseplants?.journal.pothos, undefined);
  const same = adoptStoredSave(current, serializeSave(first), "Kai");
  assert.equal(same?.houseplants?.plants.length, 2);
});
