// Harvest milestones spend no currency and pay Hustle XP only once. Both guest
// and account progress use the same allowlisted claims and reward amounts.
import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultSave } from "../save.ts";
import {
  cleanHobbyClaims,
  earnedHobbyMilestones,
  mergeHobbyRecords,
} from "./hobbyMilestones.ts";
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

test("merging hobby records keeps the furthest car meet attendance and the same object when nothing changes", () => {
  const base = createDefaultSave("Mia");
  const ahead = { ...base, carMeets: { slot: 9, attended: 3 } };
  const behind = { ...base, carMeets: { slot: 4, attended: 1 } };
  assert.deepEqual(mergeHobbyRecords(base, ahead).carMeets, ahead.carMeets);
  assert.deepEqual(mergeHobbyRecords(behind, ahead).carMeets, ahead.carMeets);
  assert.equal(mergeHobbyRecords(ahead, behind), ahead);
  assert.equal(mergeHobbyRecords(base, base), base);
});
