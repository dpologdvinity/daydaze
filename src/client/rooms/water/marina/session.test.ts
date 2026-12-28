// Fishing must cancel a pending request to enter a city car.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { driving } from "../../../world/driving.ts";
import { fishJournalDesk } from "./fishJournalDesk.ts";
import {
  recordFish,
  type FishJournal,
} from "../../../../game/hobbies/fishJournal.ts";
import { fishing, leave, press, start, tick, FLIGHT } from "./session.ts";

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

test("casting, water-entry, early reeling and a missed bite advance the session", () => {
  try {
    start(100);
    press(650, "power");
    assert.equal(fishing.get().phase, "flying");
    const landing = 650 + FLIGHT * 1000;
    tick(landing);
    assert.equal(fishing.get().phase, "waiting");
    press(landing + 50, "waiting");
    assert.equal(fishing.get().last?.outcome, "early");
    start(3000);
    press(3600, "power");
    tick(3600 + FLIGHT * 1000);
    const bite = fishing.get().biteAt;
    tick(bite);
    assert.equal(fishing.get().phase, "bite");
    tick(bite + 5000);
    assert.equal(fishing.get().last?.outcome, "lost");
  } finally {
    leave();
  }
});

test("every fishing action recording ships as an Ogg Opus file", () => {
  for (const id of ["cast", "lure", "reel", "land", "rare"]) {
    const data = readFileSync(
      new URL(`../../../../../public/audio/fish-${id}.ogg`, import.meta.url),
    );
    assert.equal(data.subarray(0, 4).toString(), "OggS");
    assert.ok(data.includes("OpusHead"));
  }
});
