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

test("merging hobby records keeps the newest car meet journal and never loses one", () => {
  const base = createDefaultSave("Mango Fan");
  const meets = { ...base, carMeets: { slot: 4, attended: 2 } };
  const newer = { ...base, carMeets: { slot: 6, attended: 1 } };
  assert.deepEqual(mergeHobbyRecords(meets, newer).carMeets, {
    slot: 6,
    attended: 2,
  });
  // One side without a journal adopts the other; a stale one changes nothing.
  assert.deepEqual(mergeHobbyRecords(base, meets).carMeets, meets.carMeets);
  assert.equal(mergeHobbyRecords(meets, base), meets);
  assert.equal(mergeHobbyRecords(newer, meets).carMeets?.slot, 6);
});
