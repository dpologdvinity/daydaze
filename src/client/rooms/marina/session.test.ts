// Fishing must cancel a pending request to enter a city car.
import assert from "node:assert/strict";
import test from "node:test";
import { driving } from "../../world/driving.ts";
import { fishJournalDesk } from "./fishJournalDesk.ts";
import { recordFish, type FishJournal } from "../../../game/fishJournal.ts";
import { fishing, leave, press, start } from "./session.ts";

test("starting boardwalk fishing cancels a pending drive request", () => {
  driving.request = "city-drive";
  start(100, "boardwalk");
  assert.equal(driving.request, null);
  assert.equal(fishing.get().phase, "power");
  leave();
});

test("a passenger must leave the vehicle before fishing", () => {
  driving.passenger = "driver";
  assert.equal(start(200, "boardwalk"), false);
  assert.equal(fishing.get().phase, "off");
  driving.passenger = null;
});

test("a landed catch stays in the journal when the player leaves the trip", () => {
  let journal: FishJournal = {};
  fishJournalDesk.set({
    record: (spot, caught) => {
      journal = recordFish(journal, spot, caught);
    },
  });
  try {
    start(100);
    fishing.set({ phase: "bite", biteAt: 200, distance: 8, seed: 3 });
    press(300, "bite");
    const caught = fishing.get().last;
    assert.ok(caught && caught.outcome === "landed");
    leave();
    assert.equal(journal.marina?.[caught.species], caught.kg);
  } finally {
    leave();
    fishJournalDesk.set({ record: null });
  }
});
