// Harvest milestones spend no currency and pay Hustle XP only once. Both guest
// and account progress use the same allowlisted claims and reward amounts.
import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultSave } from "../save.ts";
import {
  cleanHobbyClaims,
  earnedHobbyMilestones,
  freeHobbyPractices,
  mergeHobbyRecords,
  rebaseHobbyMaterials,
} from "./hobbyMilestones.ts";
import { confirmHistory, historyFull } from "./hobbyHistory.ts";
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

test("merging hobby records keeps the furthest car-meet attendance from either side", () => {
  const base = createDefaultSave("Mango Fan");
  const ahead = { ...base, carMeets: { slot: 5, attended: 3 } };
  assert.deepEqual(mergeHobbyRecords(base, ahead).carMeets, {
    slot: 5,
    attended: 3,
  });
  assert.equal(mergeHobbyRecords(ahead, base), ahead);
});

test("rebasing onto the journal the cloud just accepted changes nothing", () => {
  const save = createDefaultSave("Mango Fan");
  assert.equal(rebaseHobbyMaterials(save, save, save), save);
});

test("a pending practice meal is not a free practice until the account accepts it", () => {
  const save = createDefaultSave("Mango Fan");
  assert.equal(freeHobbyPractices(save).has("home-cooking"), false);
  const practiced = {
    ...save,
    cooking: {
      ...save.cooking,
      records: { practice: { completed: 1, best: 100 } },
      sequence: 1,
      history: [
        {
          id: "p1",
          recipe: "practice" as const,
          score: 100,
          sequence: 1,
          accountPending: true as const,
        },
      ],
    },
  };
  assert.equal(freeHobbyPractices(practiced).has("home-cooking"), true);
  assert.equal(freeHobbyPractices(practiced, true).has("home-cooking"), false);
  const confirmed = {
    ...practiced,
    cooking: {
      ...practiced.cooking,
      history: practiced.cooking.history.map((entry) => ({
        ...entry,
        confirmed: true as const,
      })),
    },
  };
  assert.equal(freeHobbyPractices(confirmed, true).has("home-cooking"), true);
});

test("receipt history helpers tolerate a missing journal", () => {
  assert.equal(historyFull(undefined, true), false);
  assert.equal(confirmHistory(undefined, []), undefined);
  assert.equal(confirmHistory(undefined), undefined);
  assert.deepEqual(confirmHistory([]), []);
  const entry = { id: "a", sequence: 1 };
  assert.deepEqual(confirmHistory([entry], [entry]), [entry]);
});
