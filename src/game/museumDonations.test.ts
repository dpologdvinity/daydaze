// Finds and rare discovery certificates can be donated exactly once.
import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultSave, loadSave, serializeSave } from "./core/save.ts";
import {
  donateItem,
  eligibleMuseumItems,
  mergeMuseumDonations,
} from "./museumDonations.ts";
import { payHobbyMilestones } from "./progression/activities.ts";

test("donation requires a discovered object and survives a reload", () => {
  const save = createDefaultSave("Guest");
  assert.equal(donateItem(save, "city:downtown-1"), save);
  const found = { ...save, finds: ["downtown-1"] };
  const donated = payHobbyMilestones(donateItem(found, "city:downtown-1"));
  assert.deepEqual(donated.donations, ["city:downtown-1"]);
  assert.deepEqual(donated.finds, found.finds);
  assert.equal(donated.progression.xp.fame, 20);
  assert.equal(donateItem(donated, "city:downtown-1"), donated);
  const restored = loadSave(serializeSave(donated), "Guest");
  assert.deepEqual(restored.donations, donated.donations);
  assert.equal(payHobbyMilestones(restored), restored);
});
test("rare certificates are issued for actual hobby discoveries", () => {
  const save = createDefaultSave("Guest");
  const withHobbies = {
    ...save,
    fishJournal: { marina: { "Sunset marlin": 15 } },
    farm: { ...save.farm, mastery: { carrot: { harvests: 3, rare: 1 } } },
  };
  const owned = eligibleMuseumItems(withHobbies).map((item) => item.id);
  assert.ok(owned.includes("fish:marina:Sunset marlin"));
  assert.ok(owned.includes("harvest:farm:carrot"));
  assert.ok(!owned.includes("fish:marina:Moonfish"));
  assert.equal(donateItem(save, "fish:marina:Sunset marlin"), save);
  const first = donateItem(withHobbies, "fish:marina:Sunset marlin");
  const second = donateItem(withHobbies, "harvest:farm:carrot");
  assert.deepEqual(mergeMuseumDonations(first, second).donations, [
    "fish:marina:Sunset marlin",
    "harvest:farm:carrot",
  ]);
});

test("rare donations survive canonical save loading after the hobby journals merge", () => {
  const save = createDefaultSave("Guest");
  save.fishJournal = { marina: { "Sunset marlin": 15 } };
  save.farm.mastery.carrot = { harvests: 1, rare: 1 };
  const donated = payHobbyMilestones(
    donateItem(
      donateItem(save, "fish:marina:Sunset marlin"),
      "harvest:farm:carrot",
    ),
  );
  const restored = loadSave(serializeSave(donated), save.name);
  assert.deepEqual(restored.donations, donated.donations);
  assert.equal(restored.progression.xp.fame, 40);
  assert.equal(restored.progression.xp.hustle, 70);
  assert.equal(payHobbyMilestones(restored), restored);
});
