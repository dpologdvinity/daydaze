// Harvest milestones spend no currency and pay Hustle XP only once. Both guest
// and account progress use the same allowlisted claims and reward amounts.
import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultSave, type SaveV1 } from "../save.ts";
import {
  cleanHobbyClaims,
  confirmHobbyScores,
  earnedHobbyMilestones,
  freeHobbyPractices,
  mergeHobbyUpload,
  mergeHobbyRecords,
  rebaseHobbyMaterials,
} from "./hobbyMilestones.ts";
import { beginCraft, finishCraft } from "../hobbies/crafting.ts";
import {
  RECIPES,
  answerRecipe,
  beginRecipe,
  finishRecipe,
} from "../hobbies/cooking.ts";
import { payHobbyMilestones } from "./activities.ts";

test("a harvest achieves the first crop milestone and never pays twice", () => {
  const save = createDefaultSave("Mango Fan");
  save.farm.mastery.carrot = { harvests: 1, rare: 0 };
  const earned = earnedHobbyMilestones(save);
  assert.deepEqual(
    earned.map((e) => e.id),
    ["farm:carrot:1"],
  );
  const paid = payHobbyMilestones(save);
  assert.equal(paid.progression.xp.hustle, 20);
  assert.deepEqual(paid.progression.hobbies, ["farm:carrot:1"]);
  assert.equal(payHobbyMilestones(paid), paid);
  assert.equal(save.progression.xp.hustle, 0);
});

test("farm and garden milestones use different claims even for the same crop", () => {
  const save = createDefaultSave("Mango Fan");
  save.farm.mastery.tomato = { harvests: 5, rare: 1 };
  save.garden.mastery.tomato = { harvests: 15, rare: 0 };
  const paid = payHobbyMilestones(save);
  assert.equal(paid.progression.xp.hustle, 20 + 40 + 50 + 20 + 40 + 80);
  assert.equal(paid.progression.hobbies.length, 6);
  assert.deepEqual(
    cleanHobbyClaims([
      "farm:tomato:5",
      "farm:tomato:5",
      "farm:herb:1",
      "garden:tomato:15",
      "farm:tomato:99",
    ]),
    ["farm:tomato:5", "garden:tomato:15"],
  );
});

function craftMany(save: SaveV1, count: number, prefix: string): SaveV1 {
  let next = save;
  for (let i = 1; i <= count; i++) {
    const run = beginCraft(next, "paper-star", null, 0, `${prefix}-${i}`);
    assert.ok(run);
    next = finishCraft(next, run, 4000);
  }
  return next;
}

function cookPractice(save: SaveV1, id: string, pending = false): SaveV1 {
  let run = beginRecipe(save.cooking, "practice", id);
  for (const step of RECIPES.practice.steps) run = answerRecipe(run, step);
  return finishRecipe(save, pending ? { ...run, accountPending: true } : run);
}

test("free practices ignore receipts still waiting on an account", () => {
  const base = createDefaultSave("Guest");
  const cooked = cookPractice(base, "pending-soup", true);
  const run = beginCraft(cooked, "paper-star", null, 0, "pending-star");
  assert.ok(run);
  const crafted = finishCraft(cooked, { ...run, accountPending: true }, 4000);
  assert.equal(freeHobbyPractices(base, true).size, 0);
  assert.equal(freeHobbyPractices(crafted, true).size, 0);
  assert.equal(freeHobbyPractices(crafted, false).size, 2);
  const settled = cookPractice(crafted, "free-soup");
  assert.equal(freeHobbyPractices(settled, true).has("home-cooking"), true);
  const star = beginCraft(settled, "paper-star", null, 0, "free-star");
  assert.ok(star);
  assert.equal(
    freeHobbyPractices(finishCraft(settled, star, 4000), true).has("crafting"),
    true,
  );
});

test("confirming hobby scores marks every pending receipt and is idempotent", () => {
  const base = createDefaultSave("Guest");
  const cooked = cookPractice(base, "confirm-soup", true);
  const run = beginCraft(cooked, "paper-star", null, 0, "confirm-star");
  assert.ok(run);
  const crafted = finishCraft(cooked, { ...run, accountPending: true }, 4000);
  const confirmed = confirmHobbyScores(crafted);
  assert.equal(confirmed.cooking.history?.[0]?.confirmed, true);
  assert.equal(confirmed.crafts.history?.[0]?.confirmed, true);
  assert.equal(confirmHobbyScores(confirmed), confirmed);
  assert.equal(confirmHobbyScores(base), base);
});

test("rebasing hobby materials keeps retained pots and skips expired receipts", () => {
  const base = createDefaultSave("Guest");
  assert.equal(rebaseHobbyMaterials(base, base, base), base);
  const uploaded = craftMany(base, 130, "up");
  const current = craftMany(uploaded, 1, "cur");
  const rebased = rebaseHobbyMaterials(base, current, uploaded);
  assert.equal(rebased.crafts.records["paper-star"]?.crafted, 131);
  const pot = {
    target: "vase" as const,
    glaze: "#ffffff",
    score: 50,
    clay: { height: 1, left: [1], right: [1] },
  };
  const shelf = Array.from({ length: 10 }, (_, i) => ({
    ...pot,
    clay: { ...pot.clay, height: 1 + i },
  }));
  const potted = rebaseHobbyMaterials(
    base,
    { ...current, pots: shelf, pottery: shelf[9] ?? null },
    { ...uploaded, pots: shelf, pottery: shelf[9] ?? null },
  );
  assert.equal(potted.pots.length, 8);
});

test("uploads merge with and without known receipts, windows and shelf caps", () => {
  const base = createDefaultSave("Guest");
  const stored = cookPractice(craftMany(base, 130, "s"), "s-soup");
  const incoming = craftMany(base, 2, "i");
  const known = () => false;
  for (const only of [true, false])
    for (const k of [undefined, known])
      assert.ok(mergeHobbyUpload(stored, incoming, only, k));
  const cooked = cookPractice(cookPractice(base, "i-soup-1"), "i-soup-2");
  const bigStore = cookPractice(
    cookPractice(craftMany(base, 130, "t"), "t-soup"),
    "t-soup-2",
  );
  const noCrafts = mergeHobbyUpload(bigStore, cooked, false, known);
  assert.ok(noCrafts.cooking.sequence >= 2);
  const old = mergeHobbyUpload(stored, incoming, false, () => true);
  assert.equal(old.crafts.records["paper-star"]?.crafted, 130);
});

test("uploads that miss ingredient spending replay them and cap the shelf", () => {
  const base = createDefaultSave("Guest");
  base.farm.groceries.wheat = 2;
  const pot = {
    target: "vase" as const,
    glaze: "#ffffff",
    score: 50,
    clay: { height: 1, left: [1], right: [1] },
  };
  const shelf = Array.from({ length: 10 }, (_, i) => ({
    ...pot,
    clay: { ...pot.clay, height: 1 + i },
  }));
  const craft = (id: string) => {
    const run = beginCraft(base, "straw-charm", null, 0, id);
    assert.ok(run);
    return { ...finishCraft(base, run, 4000), pots: shelf, pottery: pot };
  };
  const merged = mergeHobbyUpload(craft("x"), craft("y"), false);
  assert.ok((merged.crafts.records["straw-charm"]?.crafted ?? 0) >= 1);
  assert.ok(merged.pots.length <= 8);
  const same = mergeHobbyUpload(craft("x"), craft("y"), false, () => false);
  assert.ok((same.crafts.records["straw-charm"]?.crafted ?? 0) >= 1);
});

test("uploads from older cooking and crafting windows replay unknown receipts", () => {
  const base = createDefaultSave("Guest");
  let stored = base;
  for (let i = 1; i <= 130; i++) stored = cookPractice(stored, `sc-${i}`);
  let incoming = base;
  for (let i = 1; i <= 2; i++) incoming = cookPractice(incoming, `ic-${i}`);
  const merged = mergeHobbyUpload(stored, incoming, false, () => false);
  assert.ok(merged.cooking.sequence >= 130);
  const craftStored = craftMany(base, 130, "sx");
  const craftIncoming = craftMany(base, 2, "ix");
  const replayed = mergeHobbyUpload(
    craftStored,
    craftIncoming,
    false,
    () => false,
  );
  assert.ok(replayed.crafts.sequence >= 130);
});

test("finds and eligible donations earn permanent milestones; unknown ids do not", () => {
  const save = createDefaultSave("Collector");
  save.finds = ["downtown-1", "bogus-9"];
  save.donations = ["city:downtown-1", "city:downtown-2"];
  assert.deepEqual(
    earnedHobbyMilestones(save).map((e) => [e.id, e.xp, e.ladder]),
    [
      ["find:downtown-1", 10, "hustle"],
      ["donation:city:downtown-1", 20, "fame"],
    ],
  );
});

test("mergeHobbyRecords unions finds and keeps the base when nothing is new", () => {
  const base = createDefaultSave("Collector");
  base.finds = ["downtown-1"];
  const incoming = createDefaultSave("Collector");
  incoming.finds = ["downtown-2", "bogus-9"];
  const merged = mergeHobbyRecords(base, incoming);
  assert.deepEqual(merged.finds, ["downtown-1", "downtown-2"]);
  assert.equal(mergeHobbyRecords(merged, merged), merged);
});

test("the first-bouquet flag merges in from another device and stays put", () => {
  const base = createDefaultSave("Florist");
  const incoming = createDefaultSave("Florist");
  incoming.garden.arrangedBouquet = true;
  const merged = mergeHobbyRecords(base, incoming);
  assert.equal(merged.garden.arrangedBouquet, true);
  assert.equal(mergeHobbyRecords(merged, base), merged);
  assert.deepEqual(
    earnedHobbyMilestones(merged).map((m) => m.id),
    ["garden:bouquet:first"],
  );
});

test("the first finished antique awards Hustle once, including legacy projects", () => {
  const save = createDefaultSave("Guest");
  save.restoration = { stage: "sanded" };
  assert.equal(payHobbyMilestones(save), save);
  save.restoration = { stage: "finished", finish: "natural" };
  const paid = payHobbyMilestones(save);
  assert.equal(paid.progression.xp.hustle, 20);
  assert.deepEqual(paid.progression.hobbies, ["restoration:antique-table"]);
  assert.equal(payHobbyMilestones(paid), paid);
});
test("mergeHobbyRecords unions gem journals from two devices", async () => {
  const { extract } = await import("../hobbies/gemProspecting.ts");
  const base = createDefaultSave("Guest");
  const first = extract(undefined, "creek-bed", 1, 0, 50);
  const second = extract(undefined, "lookout-scree", 1, 1, 50);
  assert.ok(first);
  assert.ok(second);
  const a = { ...base, gems: first };
  const b = { ...base, gems: second };
  const merged = mergeHobbyRecords(a, b);
  assert.equal(Object.keys(merged.gems?.specimens ?? {}).length, 2);
  assert.equal(mergeHobbyRecords(merged, merged), merged);
  assert.equal(mergeHobbyRecords(merged, a), merged);
});
