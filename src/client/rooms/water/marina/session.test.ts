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
import { CASTS, NEW_TRIP } from "../../../../game/minigames/fishing.ts";
import {
  DERBY_FEE,
  activeWindow,
  enterContest,
  fieldFor,
  recordContestCatch,
} from "../../../../game/events/contests.ts";
import { earn, spend } from "../../../../game/economy/wallet.ts";
import { derbyDesk } from "./derbyDesk.ts";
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

test("derby entry charges DERBY_FEE once and a finished marina trip records catch and trophy once", () => {
  // Saturday 16:15 UTC — inside a Marina Derby window.
  const startMs = Date.UTC(2026, 11, 19, 16, 15, 0);
  const win = activeWindow("marina-derby", startMs);
  assert.ok(win);
  let state: {
    coins: number;
    contests: {
      windows: Record<string, { entered: boolean; kg: number | null }>;
      trophy: boolean;
    };
  } = {
    coins: 50,
    contests: { windows: {}, trophy: false },
  };
  const enter = (windowId: string): boolean => {
    const nextContests = enterContest(state.contests, windowId);
    if (nextContests === state.contests) return false;
    const nextCoins = spend(state.coins, DERBY_FEE);
    if (nextCoins === null) return false;
    state = { coins: nextCoins, contests: nextContests };
    return true;
  };
  assert.equal(enter(win.id), true);
  assert.equal(state.coins, 40);
  // Idempotent: second entry charges nothing.
  assert.equal(enter(win.id), false);
  assert.equal(state.coins, 40);

  const calls: { startedAt: number; finishedAt: number; kg: number }[] = [];
  derbyDesk.set({
    contests: state.contests,
    coins: state.coins,
    enter,
    recordCatch: (startedAt, finishedAt, kg) => {
      calls.push({ startedAt, finishedAt, kg });
      const recorded = recordContestCatch(
        state.contests,
        "marina-derby",
        startMs,
        startMs + 60_000,
        kg,
      );
      if (!recorded) return null;
      state = {
        coins: earn(state.coins, recorded.coins),
        contests: recorded.contests,
      };
      return recorded;
    },
  });
  try {
    const leaderKg = fieldFor(win.id)[0].kg;
    const winKg = Math.max(40, leaderKg + 5);
    start(100, "marina");
    fishing.set({
      phase: "result",
      since: 100,
      trip: {
        ...NEW_TRIP,
        catches: Array.from({ length: CASTS }, (_, i) => ({
          outcome: "landed" as const,
          species: "Sunset marlin",
          kg: i === 0 ? winKg : 0,
        })),
      },
    });
    tick(3000);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].kg, winKg);
    assert.equal(state.contests.trophy, true);
    assert.equal(state.coins, 40 + 125);
    // Calling recordCatch again for the same window does not pay twice.
    assert.equal(
      derbyDesk.get().recordCatch?.(startMs, startMs + 90_000, winKg),
      null,
    );
    assert.equal(state.coins, 40 + 125);
  } finally {
    leave();
    derbyDesk.set({
      contests: { windows: {}, trophy: false },
      coins: 0,
      enter: null,
      recordCatch: null,
    });
  }
});

// Finishes a trip at `spot` by jumping straight to a one-catch result screen.
function finishTrip(spot: "marina" | "boardwalk"): void {
  start(100, spot);
  fishing.set({
    phase: "result",
    since: 100,
    trip: {
      ...NEW_TRIP,
      catches: Array.from({ length: CASTS }, (_, i) => ({
        outcome: "landed" as const,
        species: "Sunset marlin",
        kg: i === 0 ? 3 : 0,
      })),
    },
  });
  tick(3000);
}

test("a finished marina trip without a derby callback ends cleanly", () => {
  derbyDesk.set({
    contests: { windows: {}, trophy: false },
    coins: 0,
    enter: null,
    recordCatch: null,
  });
  try {
    finishTrip("marina");
    assert.equal(fishing.get().phase, "over");
  } finally {
    leave();
  }
});

test("a finished non-marina trip never records a derby catch", () => {
  let calls = 0;
  derbyDesk.set({
    contests: { windows: {}, trophy: false },
    coins: 0,
    enter: null,
    recordCatch: () => {
      calls++;
      return null;
    },
  });
  try {
    finishTrip("boardwalk");
    assert.equal(calls, 0);
  } finally {
    leave();
    derbyDesk.set({
      contests: { windows: {}, trophy: false },
      coins: 0,
      enter: null,
      recordCatch: null,
    });
  }
});
