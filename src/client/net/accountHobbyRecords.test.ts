// A successful logout forks the latest local edits into guest play without
// losing the account wallet acknowledgment or paying its milestones twice.
import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultSave } from "../../game/save.ts";
import { cleanStrainCollection } from "../../game/inventory.ts";
import { adoptSignupSave, detachGuestSave } from "./account.ts";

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
  assert.equal(guest.name, "Guest Friend", 100);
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
  const uploaded = createDefaultSave("Guest Friend", 100);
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
