// Account hobby rewards are acknowledged atomically, while guests own their
// local progression. Delayed account responses cannot undo newer prizes.
import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultSave, type SaveV1 } from "../core/save.ts";
import { adoptHobbyPrizeState, payHobbyMilestones } from "./hobbyRewards.ts";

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

test("a harvest during signup can settle once after the signup outcome", () => {
  const save = createDefaultSave("Guest");
  save.farm.mastery.carrot = { harvests: 1, rare: 0 };
  assert.equal(payHobbyMilestones(save, true), save);
  assert.deepEqual(payHobbyMilestones(save).progression.hobbies, [
    "farm:carrot:1",
  ]);
  const attached = { ...save, hobbyCoins: 0 };
  assert.equal(payHobbyMilestones(attached), attached);
});
