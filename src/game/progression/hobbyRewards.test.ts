// Account hobby rewards are acknowledged atomically, while guests own their
// local progression. Delayed account responses cannot undo newer prizes.
import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultSave, type SaveV1 } from "../save.ts";
import {
  answerRecipe,
  beginRecipe,
  finishRecipe,
  RECIPES,
} from "../cooking.ts";
import { confirmHobbyScores, freeHobbyPractices } from "./hobbyMilestones.ts";
import {
  adoptHobbyPrizeState,
  payHobbyMilestones,
  payMergedHobbyScores,
} from "./hobbyRewards.ts";

test("guest milestones pay locally, and account milestones await settlement", () => {
  const before = createDefaultSave("Mango Fan");
  before.progression.xp.hustle = 230;
  before.farm.mastery.carrot = { harvests: 1, rare: 0 };
  const guest = payHobbyMilestones(before);
  assert.equal(guest.progression.xp.hustle, 250);
  assert.equal(guest.coins, before.coins + 100);
  const account = { ...before, hobbyCoins: 0 };
  assert.equal(payHobbyMilestones(account), account);
});

test("delayed prize replies preserve newer account bests and daily claims", () => {
  const current: SaveV1 = {
    ...createDefaultSave("Mango Fan"),
    hobbyCoins: 100,
    bests: { bowling: 50, "pet-show": 90 },
    challenges: { day: 10, done: ["bowling", "pet-show"] },
  };
  const stale = {
    hobbyCoins: 50,
    bests: { "pet-show": 60 },
    challenges: { day: 10, done: [] },
  };
  assert.equal(adoptHobbyPrizeState(current, stale), current);
  const authoritative = adoptHobbyPrizeState(current, stale, true);
  assert.equal(authoritative.bests["pet-show"], 60);
  assert.deepEqual(authoritative.challenges.done, ["bowling"]);
  assert.equal(authoritative.coins, current.coins);
});

test("guest milestone payment is a no-op without an unclaimed harvest", () => {
  const before = createDefaultSave("Mango Fan");
  assert.equal(payHobbyMilestones(before), before);
  before.farm.mastery.carrot = { harvests: 1, rare: 0 };
  const claimed = payHobbyMilestones(before);
  assert.deepEqual(claimed.progression.hobbies, ["farm:carrot:1"]);
  assert.equal(payHobbyMilestones(claimed), claimed);
  const account = adoptHobbyPrizeState(claimed, { ...claimed, hobbyCoins: 0 });
  assert.equal(account.coins, claimed.coins);
  assert.equal(account.hobbyCoins, 0);
});

test("merging two guest practice runs pays only the first score", () => {
  const guest = createDefaultSave("Guest");
  const prepare = (save: SaveV1) =>
    RECIPES.practice.steps.reduce(
      answerRecipe,
      beginRecipe(save.cooking, "practice"),
    );
  const first = finishRecipe(guest, prepare(guest));
  const both = finishRecipe(first, { ...prepare(first), score: 25 });
  const paid = payMergedHobbyScores(guest, both, 0);
  assert.deepEqual(paid.bests, { "home-cooking": 100 });
  assert.ok(paid.coins > both.coins);
  assert.equal(paid.coins, payMergedHobbyScores(guest, first, 0).coins);
  assert.equal(paid.cooking.records.practice?.completed, 2);
  const existing = { ...paid, cooking: first.cooking };
  assert.equal(payMergedHobbyScores(existing, paid, 0), paid);
});

test("practice eligibility excludes pending account receipts until confirmation", () => {
  const guest = createDefaultSave("Guest");
  const run = RECIPES.practice.steps.reduce(
    answerRecipe,
    beginRecipe(guest.cooking, "practice"),
  );
  const pending = finishRecipe(
    { ...guest, hobbyCoins: 0 },
    {
      ...run,
      accountPending: true,
    },
  );
  assert.deepEqual([...freeHobbyPractices(pending)], ["home-cooking"]);
  assert.equal(freeHobbyPractices(pending, true).size, 0);
  const confirmed = confirmHobbyScores(pending);
  assert.deepEqual([...freeHobbyPractices(confirmed, true)], ["home-cooking"]);
  assert.equal(confirmHobbyScores(confirmed), confirmed);
});

/** A save whose journal holds the given practice receipts. */
function practiced(ids: readonly string[]): SaveV1 {
  const save = createDefaultSave("Mango Fan");
  return {
    ...save,
    cooking: {
      ...save.cooking,
      records: { practice: { completed: ids.length, best: 100 } },
      sequence: ids.length,
      history: ids.map((id, index) => ({
        id,
        recipe: "practice" as const,
        score: 100,
        sequence: index + 1,
      })),
    },
  };
}

test("regrading merged receipts is skipped once the base tab has been paid", () => {
  const merged = practiced(["p1"]);
  const paidBase = { ...createDefaultSave("Mango Fan"), hobbyCoins: 5 };
  assert.equal(payMergedHobbyScores(paidBase, merged, 0), merged);
});

test("only the first new practice meal can pay, and none after a practice already paid", () => {
  const fresh = createDefaultSave("Mango Fan");
  const one = payMergedHobbyScores(fresh, practiced(["p1"]), 0);
  const two = payMergedHobbyScores(fresh, practiced(["p1", "p2"]), 0);
  assert.equal(two.coins, one.coins);
  // a base that already practiced pays nothing for later practice receipts
  const base = practiced(["p0"]);
  const later = payMergedHobbyScores(base, practiced(["p0", "p3"]), 0);
  assert.equal(later.coins, base.coins);
  // receipts the base already holds are never graded again
  assert.equal(
    payMergedHobbyScores(base, practiced(["p0"]), 0).coins,
    base.coins,
  );
});

test("adopting account prizes handles missing server bests and a newer or older challenge day", () => {
  const local: SaveV1 = {
    ...createDefaultSave("Mango Fan"),
    hobbyCoins: 10,
    bests: { "pet-show": 40 },
    challenges: { day: 3, done: ["pet-show"] },
  };
  const server = {
    hobbyCoins: 10,
    bests: { "home-cooking": 70 },
    challenges: { day: 4, done: ["home-cooking" as const] },
  };
  // a newer server day drops yesterday's local claims and keeps the new ones
  const moved = adoptHobbyPrizeState(local, server);
  assert.deepEqual(moved.challenges, { day: 4, done: ["home-cooking"] });
  assert.deepEqual(moved.bests, { "pet-show": 40, "home-cooking": 70 });
  // authoritative replies also forget a best the account no longer has
  const exact = adoptHobbyPrizeState(local, server, true);
  assert.deepEqual(exact.bests, { "home-cooking": 70 });
  // an older server day keeps today's local claims and ignores the stale ones
  const stale = adoptHobbyPrizeState(local, {
    hobbyCoins: 10,
    bests: { "pet-show": 40 },
    challenges: { day: 2, done: ["pet-show" as const] },
  });
  assert.equal(stale, local);
});
