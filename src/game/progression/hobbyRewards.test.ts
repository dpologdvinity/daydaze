// Account hobby rewards are acknowledged atomically, while guests own their
// local progression. Delayed account responses cannot undo newer prizes.
import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultSave, type SaveV1 } from "../save.ts";
import {
  adoptHobbyPrizeState,
  payHobbyMilestones,
  payMergedHobbyScores,
} from "./hobbyRewards.ts";
import { beginCraft, finishCraft } from "../crafting.ts";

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

test("merged scores pay one free practice per game and honor daily claims", () => {
  const base = createDefaultSave("Mango Fan");
  assert.equal(payMergedHobbyScores({ ...base, hobbyCoins: 0 }, base, 0), base);
  let merged = base;
  for (let i = 1; i <= 2; i++) {
    const run = beginCraft(merged, "paper-star", null, 0, `star-${i}`);
    assert.ok(run);
    merged = finishCraft(merged, run, 4000);
  }
  const paid = payMergedHobbyScores(base, merged, Date.now());
  const once = payMergedHobbyScores(base, craftOnce(base), Date.now());
  assert.equal(paid.coins, once.coins);
  assert.equal(payMergedHobbyScores(merged, merged, Date.now()), merged);
});

function craftOnce(save: SaveV1): SaveV1 {
  const run = beginCraft(save, "paper-star", null, 0, "star-1");
  assert.ok(run);
  return finishCraft(save, run, 4000);
}

test("account prize adoption merges days, bests and challenges", () => {
  const save: SaveV1 = {
    ...createDefaultSave("Mango Fan"),
    hobbyCoins: 10,
    bests: { "pet-show": 5 },
    challenges: { day: 3, done: ["pet-show"] },
  };
  const next = adoptHobbyPrizeState(save, {
    hobbyCoins: 20,
    bests: { "pet-show": 9, crafting: 70 },
    challenges: { day: 4, done: ["crafting", "runway"] },
  });
  assert.equal(next.hobbyCoins, 20);
  assert.equal(next.coins, save.coins + 10);
  assert.equal(next.bests["pet-show"], 9);
  assert.equal(next.bests.crafting, 70);
  assert.deepEqual(next.challenges, { day: 4, done: ["crafting"] });
  const older = adoptHobbyPrizeState(save, {
    hobbyCoins: 10,
    bests: {},
    challenges: { day: 2, done: ["pet-show"] },
  });
  assert.equal(older, save);
  const fresh = adoptHobbyPrizeState(
    {
      ...createDefaultSave("Mango Fan"),
      bests: save.bests,
      challenges: save.challenges,
    },
    {
      hobbyCoins: 0,
      bests: { "pet-show": 1 },
      challenges: { day: 3, done: [] },
    },
  );
  assert.equal(fresh.bests["pet-show"], 5);
});
