// Unit tests for Skee-Ball session phase transitions and score-cue timing.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  playArcadeSound,
  resetArcadeCooldowns,
  skeeEndSound,
  skeeScoreSound,
} from "../../../../audio/arcadeSounds.ts";
import { BALLS, total } from "../../../../game/minigames/skeeBall.ts";
import {
  END_CUE_DELAY_MS,
  ROLL_TIME,
  SCORE_AT,
  leave,
  leaveFestival,
  festivalRemainingMs,
  press,
  skee,
  start,
  startFestival,
  syncFestivalClock,
  tick,
} from "./session.ts";

import { FESTIVALS } from "../../../../game/events/festivals/registry.ts";
import { admitFestivalRun } from "../../../../game/events/festivals/activities.ts";
import { cityInstant } from "../../../../game/events/festivals/civilDate.ts";
import { prizeDesk } from "../../../ui/state/prizeDesk.ts";
import type { CityDateSnapshot } from "../../../city/weather/season.ts";

beforeEach(() => {
  resetArcadeCooldowns();
  leave();
});

test("start enters aim phase with scored flag cleared", () => {
  start(1000);
  const s = skee.get();
  assert.equal(s.phase, "aim");
  assert.equal(s.since, 1000);
  assert.equal(s.scored, false);
});

test("press advances aim -> power -> rolling and ignores stale phase labels", () => {
  start(1000);
  // Stale label should be dropped.
  press(1100, "power");
  assert.equal(skee.get().phase, "aim");

  press(1200, "aim");
  assert.equal(skee.get().phase, "power");

  press(1400, "power");
  const s = skee.get();
  assert.equal(s.phase, "rolling");
  assert.equal(s.scored, false);
  assert.equal(s.game.rolls.length, 1);
  assert.notEqual(s.last, null);
});

test("tick marks a rolling ball scored at SCORE_AT and finishes it at ROLL_TIME", () => {
  start(0);
  press(100, "aim");
  press(200, "power");

  tick(200 + ROLL_TIME * 1000 * (SCORE_AT - 0.05));
  assert.equal(skee.get().scored, false);
  assert.equal(skee.get().phase, "rolling");

  tick(200 + ROLL_TIME * 1000 * SCORE_AT + 1);
  assert.equal(skee.get().scored, true);
  assert.equal(skee.get().phase, "rolling");

  tick(200 + ROLL_TIME * 1000);
  assert.equal(skee.get().phase, "aim");
});

test("tick transitions to over after the final ball", () => {
  let t = 0;
  start(t);
  for (let i = 0; i < BALLS; i++) {
    t += 100;
    press(t, "aim");
    t += 100;
    press(t, "power");
    t += ROLL_TIME * 1000;
    tick(t);
  }
  const s = skee.get();
  assert.equal(s.phase, "over");
  assert.equal(s.scored, true);
  assert.equal(s.game.rolls.length, BALLS);
});

test("skipping straight past ROLL_TIME on final ball plays score cue before delaying fanfare", () => {
  let t = 0;
  start(t);
  for (let i = 0; i < BALLS; i++) {
    t += 100;
    press(t, "aim");
    t += 100;
    press(t, "power");
    t += ROLL_TIME * 1000;
    tick(t);
  }
  const s = skee.get();
  const scoreId = skeeScoreSound(s.last ?? 0);
  const endId = skeeEndSound(total(s.game));
  // Final ball's score cue already fired at t (inside cooldown).
  assert.equal(playArcadeSound(scoreId, 0.55, t), false);
  // End fanfare has not fired yet at t.
  assert.equal(playArcadeSound(endId, 0.65, t), true);

  // Fresh game skipping straight past ROLL_TIME, then advancing to END_CUE_DELAY_MS.
  resetArcadeCooldowns();
  t = 0;
  start(t);
  for (let i = 0; i < BALLS; i++) {
    t += 100;
    press(t, "aim");
    t += 100;
    press(t, "power");
    t += ROLL_TIME * 1000;
    tick(t);
  }
  const endId2 = skeeEndSound(total(skee.get().game));
  tick(t + END_CUE_DELAY_MS - 1);
  tick(t + END_CUE_DELAY_MS);
  // End fanfare fired at t + END_CUE_DELAY_MS (inside cooldown).
  assert.equal(playArcadeSound(endId2, 0.65, t + END_CUE_DELAY_MS), false);
});

test("leave clears a pending end-of-game fanfare", () => {
  let t = 0;
  start(t);
  for (let i = 0; i < BALLS; i++) {
    t += 100;
    press(t, "aim");
    t += 100;
    press(t, "power");
    t += ROLL_TIME * 1000;
    tick(t);
  }
  const endId = skeeEndSound(total(skee.get().game));
  leave();
  tick(t + END_CUE_DELAY_MS);
  // Fanfare must not have fired after leave().
  assert.equal(playArcadeSound(endId, 0.65, t + END_CUE_DELAY_MS), true);
});

// The actual Skee-Ball state machine settles only its own completed round.
const fairDate = { year: 2027, month: 7, day: 15 };
const fairMs = cityInstant(fairDate);
const enabled = FESTIVALS.map((f) =>
  f.id === "boardwalk-fair" ? { ...f, status: "enabled" as const } : f,
);
function festivalRound(mode: "preview" | "live", nowMs = fairMs) {
  const run = admitFestivalRun(
    "fair-skee-ball",
    {
      room: "boardwalk-arcade",
      tier: "teen",
      nowMs,
      mode,
      includePlanned: mode === "preview",
    },
    "test-run",
    enabled,
  );
  assert.ok(run);
  return run;
}
function finishRound(startTime = 0) {
  let t = startTime;
  for (let i = 0; i < BALLS; i++) {
    t += 100;
    press(t, "aim");
    t += 550;
    press(t, "power");
    t += ROLL_TIME * 1000;
    tick(t);
  }
  return t;
}

test("ordinary rounds still pay exactly once without festival context", () => {
  prizeDesk.set({ pending: null, queue: [] });
  start(0);
  const t = finishRound();
  assert.equal(skee.get().festival, null);
  assert.deepEqual(prizeDesk.get().pending, {
    game: "skee-ball",
    score: total(skee.get().game),
  });
  tick(t + 100);
  assert.deepEqual(prizeDesk.get().queue, []);
  prizeDesk.set({ pending: null, queue: [] });
});

test("festival preview reuses real rolls, produces a single transient result, and pays no ordinary prize", () => {
  prizeDesk.set({ pending: null, queue: [] });
  const run = festivalRound("preview");
  let snapshot: CityDateSnapshot = {
    source: "url-preview",
    date: fairDate,
    nowMs: fairMs,
  };
  assert.equal(
    startFestival(0, run, () => snapshot),
    true,
  );
  assert.equal(
    startFestival(1, run, () => snapshot),
    false,
  );
  const t = finishRound();
  assert.equal(skee.get().phase, "over");
  const result = skee.get().festival;
  assert.equal(result?.state, "completed");
  if (result?.state !== "completed") assert.fail();
  assert.equal(result.receipt.context.mode, "preview");
  assert.equal(result.receipt.score, total(skee.get().game));
  assert.equal(result.receipt.qualified, true);
  assert.equal(prizeDesk.get().pending, null);
  tick(t + 100);
  assert.equal(syncFestivalClock(t + 100), true);
  assert.equal(skee.get().festival, result);
  snapshot = { ...snapshot, source: "live" };
  syncFestivalClock(t + 100);
  assert.equal(skee.get().festival, null);
  assert.equal(skee.get().phase, "off");
});

test("live challenge completion is a separate candidate with no ordinary prize, replay starts fresh", () => {
  prizeDesk.set({ pending: null, queue: [] });
  const run = festivalRound("live");
  const snapshot: CityDateSnapshot = {
    nowMs: fairMs,
    date: fairDate,
    source: "live",
  };
  assert.equal(
    startFestival(0, run, () => snapshot),
    true,
  );
  const t = finishRound();
  assert.equal(skee.get().festival?.state, "completed");
  assert.equal(prizeDesk.get().pending, null);
  start(t + 1);
  assert.equal(skee.get().festival, null);
  assert.equal(skee.get().phase, "aim");
});

test("deadline, walking away and preview reset abort unfinished runs without payout", () => {
  prizeDesk.set({ pending: null, queue: [] });
  const run = festivalRound("preview");
  let snapshot: CityDateSnapshot = {
    source: "dev-preview",
    date: fairDate,
    nowMs: fairMs,
  };
  assert.equal(
    startFestival(0, run, () => snapshot),
    true,
  );
  tick(run.context.deadlineMs - fairMs);
  assert.equal(skee.get().festival?.state, "aborted");
  assert.equal(skee.get().phase, "off");
  assert.equal(prizeDesk.get().pending, null);
  assert.equal(
    startFestival(0, run, () => snapshot),
    true,
  );
  leave();
  assert.equal(skee.get().festival?.state, "aborted");
  assert.equal(skee.get().phase, "off");
  assert.equal(
    startFestival(0, run, () => snapshot),
    true,
  );
  snapshot = { ...snapshot, nowMs: fairMs + 1 };
  syncFestivalClock(1);
  assert.equal(skee.get().festival?.state, "aborted");
  assert.equal(skee.get().phase, "off");
  assert.equal(
    startFestival(0, run, () => snapshot),
    false,
  );
  assert.equal(prizeDesk.get().pending, null);
});

test("live clock correction can expire a round before its monotonic timer", () => {
  const run = festivalRound("live");
  let snapshot: CityDateSnapshot = {
    source: "live",
    date: fairDate,
    nowMs: fairMs,
  };
  assert.equal(
    startFestival(0, run, () => snapshot),
    true,
  );
  assert.equal(festivalRemainingMs(500), 119_500);
  snapshot = { ...snapshot, nowMs: run.context.deadlineMs };
  press(500, "aim");
  assert.equal(skee.get().phase, "off");
  assert.equal(skee.get().festival?.state, "aborted");
  assert.equal(festivalRemainingMs(500), 0);
});

test("a preview reset before completion clears the game and blocks a stale terminal callback", () => {
  prizeDesk.set({ pending: null, queue: [] });
  const run = festivalRound("preview");
  let snapshot: CityDateSnapshot = {
    source: "url-preview",
    date: fairDate,
    nowMs: fairMs,
  };
  assert.equal(
    startFestival(0, run, () => snapshot),
    true,
  );
  for (let i = 0, t = 0; i < BALLS; i++) {
    press((t += 100), "aim");
    press((t += 550), "power");
    if (i === BALLS - 1) {
      snapshot = { ...snapshot, source: "live" };
      tick(t + ROLL_TIME * 1000);
    } else tick((t += ROLL_TIME * 1000 + 1));
  }
  assert.equal(skee.get().phase, "off");
  assert.equal(skee.get().festival, null);
  assert.equal(prizeDesk.get().pending, null);
  leaveFestival();
  start(0);
  leaveFestival();
  assert.equal(skee.get().phase, "aim");
});

test("the final already-played score cue is followed immediately by its fanfare", () => {
  let t = 0;
  start(t);
  for (let i = 0; i < BALLS; i++) {
    press((t += 100), "aim");
    press((t += 550), "power");
    tick(t + ROLL_TIME * SCORE_AT * 1000 + 1);
    tick((t += ROLL_TIME * 1000 + 1));
  }
  assert.equal(skee.get().phase, "over");
  assert.equal(
    playArcadeSound(skeeEndSound(total(skee.get().game)), 0.65, t),
    false,
  );
  prizeDesk.set({ pending: null, queue: [] });
});

test("a strong straight ball uses the high-ring cue, leaving a challenge retains its abort", () => {
  const run = festivalRound("live");
  const snapshot: CityDateSnapshot = {
    nowMs: fairMs,
    date: fairDate,
    source: "live",
  };
  assert.equal(
    startFestival(0, run, () => snapshot),
    true,
  );
  press(0, "aim");
  press(560, "power");
  assert.equal(skee.get().last, 50);
  tick(560 + ROLL_TIME * SCORE_AT * 1000 + 1);
  assert.equal(skee.get().scored, true);
  leave();
  assert.equal(skee.get().festival?.state, "aborted");
  assert.equal(syncFestivalClock(2_000), true);
});
