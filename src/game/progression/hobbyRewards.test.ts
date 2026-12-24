// Account hobby rewards are acknowledged atomically, while guests own their
// local progression.
import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultSave, loadSave, serializeSave } from "../save.ts";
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
  assert.equal(loadSave(serializeSave(account), account.name).hobbyCoins, 0);
  assert.equal(
    loadSave(serializeSave(guest), guest.name).hobbyCoins,
    undefined,
  );
});

test("wallet acknowledgments add only unpaid rank coins after local spending", () => {
  const save = { ...createDefaultSave("Mango Fan"), coins: 70, hobbyCoins: 0 };
  const paid = adoptHobbyPrizeState(save, { hobbyCoins: 100 });
  assert.equal(paid.coins, 170);
  assert.equal(adoptHobbyPrizeState(paid, { hobbyCoins: 100 }), paid);
  assert.equal(adoptHobbyPrizeState(paid, { hobbyCoins: 0 }), paid);
});

test("guest milestone payment is a no-op without an unclaimed harvest", () => {
  const before = createDefaultSave("Mango Fan");
  assert.equal(payHobbyMilestones(before), before);
  before.farm.mastery.carrot = { harvests: 1, rare: 0 };
  const claimed = payHobbyMilestones(before);
  assert.deepEqual(claimed.progression.hobbies, ["farm:carrot:1"]);
  assert.equal(payHobbyMilestones(claimed), claimed);
  const account = adoptHobbyPrizeState(claimed, { hobbyCoins: 0 });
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
