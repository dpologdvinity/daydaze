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
  press,
  skee,
  start,
  tick,
} from "./session.ts";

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
