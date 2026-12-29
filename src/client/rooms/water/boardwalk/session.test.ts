// Unit tests for Skee-Ball session phase transitions and score-cue timing.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { resetArcadeCooldowns } from "../../../../audio/arcadeSounds.ts";
import { BALLS } from "../../../../game/minigames/skeeBall.ts";
import {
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
