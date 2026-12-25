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

test("finds and eligible donations earn permanent milestones; unknown ids do not", () => {
  const save = createDefaultSave("Collector");
  save.finds = ["downtown-1", "bogus-9"];
  save.donations = ["city:downtown-1", "city:downtown-2"];
  assert.deepEqual(
    earnedHobbyMilestones(save).map((e) => [e.id, e.xp, e.ladder]),
    [
      ["find:downtown-1", 10, "hustle"],
      ["donation:city:downtown-1", 20, "fame"],
    ],
  );
});

test("mergeHobbyRecords unions finds and keeps the base when nothing is new", () => {
  const base = createDefaultSave("Collector");
  base.finds = ["downtown-1"];
  const incoming = createDefaultSave("Collector");
  incoming.finds = ["downtown-2", "bogus-9"];
  const merged = mergeHobbyRecords(base, incoming);
  assert.deepEqual(merged.finds, ["downtown-1", "downtown-2"]);
  assert.equal(mergeHobbyRecords(merged, merged), merged);
});
