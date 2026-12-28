// Account-owned hobby receipts remain pending through a transport guest session.
import assert from "node:assert/strict";
import test from "node:test";
import {
  account,
  accountHobby,
  adoptSignupSave,
  detachGuestSave,
  signIn,
  signOut,
} from "./account.ts";
import { cleanStrainCollection } from "../../game/economy/inventory.ts";
import { createDefaultSave } from "../../game/save.ts";
import { beginCraft, finishCraft } from "../../game/hobbies/crafting.ts";
import { confirmHobbyScores } from "../../game/progression/hobbyMilestones.ts";
import { adopt } from "../../game/venues/outdoors/pet.ts";
import {
  answerShowCue,
  beginPetShow,
  recordPetShow,
} from "../../game/hobbies/petTraining.ts";
import { applyPrize, scorePrize } from "../../game/progression/prizeRewards.ts";

test("account ownership survives disconnection and ends when the guest copy is detached", async () => {
  const before = account.get();
  const save = createDefaultSave("Player");
  try {
    account.set({ me: null });
    assert.equal(accountHobby(save), false);
    assert.equal(accountHobby({ ...save, hobbyCoins: 0 }), true);
    account.set({
      me: { id: "player", name: "Player", isGuest: false, isAdmin: false },
    });
    assert.equal(accountHobby(save), true);
    assert.equal(accountHobby({ ...save, name: "Other" }), false);
    account.set({
      me: { id: "guest", name: "Guest", isGuest: true, isAdmin: false },
    });
    assert.equal(accountHobby({ ...save, hobbyCoins: 0 }), true);
    assert.equal(accountHobby({ ...save, name: "Guest" }), false);
    const onSave = () =>
      assert.fail("Offline account commands must not change the save");
    await signIn("login", "Player", "password", save, onSave);
    await signOut(save, onSave);
  } finally {
    account.set(before);
  }
});

test("logout retains newer ordinary edits and the acknowledged wallet once", () => {
  const uploaded = { ...createDefaultSave("Player"), hobbyCoins: 0 };
  const current = {
    ...uploaded,
    coins: uploaded.coins + 5,
    onboarded: true,
    progression: {
      ...uploaded.progression,
      xp: { ...uploaded.progression.xp, street: 20 },
    },
  };
  const acknowledged = {
    ...uploaded,
    coins: uploaded.coins + 20,
    hobbyCoins: 20,
  };
  const guest = detachGuestSave(uploaded, current, acknowledged, "Guest", 100);
  assert.equal(guest.name, "Guest");
  assert.equal(guest.coins, uploaded.coins + 25);
  assert.equal(guest.onboarded, true);
  assert.equal(guest.progression.xp.street, 20);
  assert.equal(guest.hobbyCoins, undefined);
  assert.equal(
    detachGuestSave(uploaded, uploaded, acknowledged, "Guest", 100).coins,
    acknowledged.coins,
  );
});

test("logout pays only a show completed after the account upload began", () => {
  const now = Date.UTC(2026, 11, 23);
  const pet = adopt("cat", "Mochi", 1);
  assert.ok(pet);
  const complete = (current: typeof pet, id: string) => {
    let run = beginPetShow(current.training, 100, id);
    for (const cue of run.cues) run = answerShowCue(run, cue);
    return {
      ...current,
      training: recordPetShow(current.training, {
        ...run,
        accountPending: true,
      }),
    };
  };
  const first = complete(pet, "first");
  const uploaded = {
    ...createDefaultSave("Player"),
    hobbyCoins: 0,
    pet: first,
  };
  const prize = scorePrize(
    uploaded,
    "pet-show",
    first.training.lastShow?.score ?? 0,
    now,
  );
  assert.ok(prize);
  const paid = applyPrize(uploaded, "pet-show", prize);
  const accepted = { ...paid, hobbyCoins: paid.coins - uploaded.coins };
  const current = { ...uploaded, pet: complete(first, "second") };
  const guest = detachGuestSave(uploaded, current, accepted, "Guest", now);
  assert.equal(guest.pet?.training.shows, 2);
  assert.ok(guest.coins > accepted.coins);
  assert.ok(guest.progression.xp.fame > accepted.progression.xp.fame);
  assert.ok(
    guest.pet?.training.showHistory?.every((receipt) => receipt.confirmed),
  );
  assert.equal(guest.hobbyCoins, undefined);
});

test("logout preserves the accepted craft and a later local craft", () => {
  const now = Date.UTC(2026, 11, 23);
  const initial = { ...createDefaultSave("Player"), hobbyCoins: 0 };
  initial.farm.groceries.wheat = 2;
  const complete = (save: typeof initial, id: string) => {
    const run = beginCraft(save, "straw-charm", null, 100, id);
    assert.ok(run);
    return finishCraft(save, { ...run, accountPending: true }, 3100);
  };
  const uploaded = complete(initial, "rejected");
  const acceptedCraft = complete(initial, "accepted");
  const prize = scorePrize(
    acceptedCraft,
    "crafting",
    acceptedCraft.crafts.last?.score ?? 0,
    now,
  );
  assert.ok(prize);
  const settled = confirmHobbyScores(
    applyPrize(acceptedCraft, "crafting", prize),
  );
  const accepted = { ...settled, hobbyCoins: settled.coins - initial.coins };
  const harvested = {
    ...uploaded,
    farm: {
      ...uploaded.farm,
      groceries: { ...uploaded.farm.groceries, wheat: 2 },
    },
  };
  const current = complete(harvested, "newer");
  const guest = detachGuestSave(uploaded, current, accepted, "Guest", now);
  assert.deepEqual(
    guest.crafts.history?.map((entry) => entry.id),
    ["accepted", "newer"],
  );
  assert.equal(guest.crafts.records["straw-charm"]?.owned, 2);
  assert.equal(guest.farm.groceries.wheat, 0);
  assert.ok(guest.coins > accepted.coins);
  assert.ok(guest.progression.xp.hustle > accepted.progression.xp.hustle);
  assert.equal(guest.hobbyCoins, undefined);
});

test("logout preserves later local harvests and pays only unacknowledged guest milestones", () => {
  const uploaded = { ...createDefaultSave("Mango Fan"), hobbyCoins: 0 };
  uploaded.progression.xp.hustle = 230;
  uploaded.farm.mastery.carrot = { harvests: 1, rare: 0 };
  const accepted = {
    ...uploaded,
    coins: uploaded.coins + 100,
    hobbyCoins: 100,
    strainCollection: cleanStrainCollection(["mango-mosaic"]),
    progression: {
      ...uploaded.progression,
      xp: { ...uploaded.progression.xp, hustle: 250 },
      hobbies: ["farm:carrot:1"],
    },
  };
  const current = {
    ...uploaded,
    coins: uploaded.coins - 10,
    strainCollection: cleanStrainCollection(["velvet-orbit"]),
    garden: { ...uploaded.garden, mastery: { herb: { harvests: 1, rare: 0 } } },
  };
  const guest = detachGuestSave(
    uploaded,
    current,
    accepted,
    "Guest Friend",
    100,
  );
  assert.equal(guest.name, "Guest Friend");
  assert.equal(guest.hobbyCoins, undefined);
  assert.equal(guest.coins, 190);
  assert.deepEqual(guest.strainCollection, ["mango-mosaic", "velvet-orbit"]);
  assert.equal(guest.progression.xp.hustle, 270);
  assert.deepEqual(guest.progression.hobbies, [
    "farm:carrot:1",
    "garden:herb:1",
  ]);
});

test("logout with no newer edits adopts the acknowledged wallet exactly once", () => {
  const uploaded = { ...createDefaultSave("Mango Fan"), hobbyCoins: 0 };
  uploaded.progression.xp.hustle = 230;
  uploaded.farm.mastery.carrot = { harvests: 1, rare: 0 };
  const accepted = {
    ...uploaded,
    coins: uploaded.coins + 100,
    hobbyCoins: 100,
    progression: {
      ...uploaded.progression,
      xp: { ...uploaded.progression.xp, hustle: 250 },
      hobbies: ["farm:carrot:1"],
    },
  };
  const guest = detachGuestSave(
    uploaded,
    uploaded,
    accepted,
    "Guest Friend",
    100,
  );
  assert.equal(guest.coins, accepted.coins);
  assert.equal(guest.progression.xp.hustle, 250);
  assert.deepEqual(guest.progression.hobbies, ["farm:carrot:1"]);
  assert.equal(guest.hobbyCoins, undefined);
});

test("signup acknowledges rank rewards while preserving edits made during upload", () => {
  const uploaded = createDefaultSave("Guest Friend");
  uploaded.progression.xp.hustle = 230;
  const accepted = {
    ...uploaded,
    name: "Mango Fan",
    coins: uploaded.coins + 100,
    hobbyCoins: 100,
    strainCollection: cleanStrainCollection(["velvet-orbit"]),
    progression: {
      ...uploaded.progression,
      xp: { ...uploaded.progression.xp, hustle: 250 },
    },
  };
  const unchanged = adoptSignupSave(uploaded, uploaded, accepted);
  assert.equal(unchanged.name, accepted.name);
  assert.equal(unchanged.coins, accepted.coins);
  assert.equal(unchanged.hobbyCoins, 100);
  assert.equal(unchanged.progression.xp.hustle, 250);
  const current = {
    ...uploaded,
    coins: uploaded.coins - 10,
    strainCollection: cleanStrainCollection(["mango-mosaic"]),
    onboarded: true,
    progression: {
      ...uploaded.progression,
      xp: { ...uploaded.progression.xp, hustle: 270 },
    },
  };
  const newer = adoptSignupSave(uploaded, current, accepted);
  assert.equal(newer.coins, accepted.coins - 10);
  assert.equal(newer.name, accepted.name);
  assert.equal(newer.onboarded, true);
  assert.deepEqual(newer.strainCollection, ["mango-mosaic", "velvet-orbit"]);
  assert.equal(newer.progression.xp.hustle, 270);
});
