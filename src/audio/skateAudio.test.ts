// Unit tests for skatepark rolling mix, launch/landing cues, and cleanup.
import assert from "node:assert/strict";
import { test } from "node:test";
import { AIR, PASS } from "../game/minigames/skate.ts";
import {
  landingGain,
  newSkateAudioState,
  pipeSpeedAt,
  resetSkateAudio,
  skateRollMix,
  stepSkateAudio,
} from "./skateAudio.ts";

test("skateRollMix stops below threshold and scales level and rate with speed", () => {
  assert.deepEqual(skateRollMix(0), { level: 0, rate: 0.78 });
  assert.deepEqual(skateRollMix(0.01), { level: 0, rate: 0.78 });
  assert.deepEqual(skateRollMix(Number.NaN), { level: 0, rate: 0.78 });

  const slow = skateRollMix(0.2);
  const fast = skateRollMix(1);
  assert.ok(slow.level > 0);
  assert.ok(fast.level > slow.level);
  assert.ok(fast.rate > slow.rate);
  // Values above 1 clamp cleanly.
  assert.deepEqual(skateRollMix(2.5), fast);
});

test("pipeSpeedAt peaks in the flat bottom and is zero at the lips and in the air", () => {
  assert.equal(pipeSpeedAt(0), 0);
  assert.ok(pipeSpeedAt(PASS / 2) > 0.99);
  assert.equal(pipeSpeedAt(PASS + 0.1), 0);
  assert.equal(pipeSpeedAt(PASS + AIR + PASS / 2) > 0.99, true);
  assert.equal(pipeSpeedAt(-1), 0);
});

test("stepSkateAudio starts rolling on the ramp, cues wheels on launch and land on touchdown", () => {
  const state = newSkateAudioState();

  // Not riding: silent, no cues.
  assert.deepEqual(
    stepSkateAudio(state, {
      riding: false,
      airborne: false,
      speed: 0.8,
      lip: 0,
      grade: null,
      trickOnLip: false,
    }),
    { roll: { level: 0, rate: 0.78 }, cues: [] },
  );

  // Rolling down the ramp.
  const rolling = stepSkateAudio(state, {
    riding: true,
    airborne: false,
    speed: 0.7,
    lip: 0,
    grade: null,
    trickOnLip: false,
  });
  assert.ok(rolling.roll.level > 0);
  assert.deepEqual(rolling.cues, []);

  // Launching off lip 0 with a trick: roll stops, wheels spin cue plays once.
  const launch = stepSkateAudio(state, {
    riding: true,
    airborne: true,
    speed: 0,
    lip: 0,
    grade: "perfect",
    trickOnLip: true,
  });
  assert.equal(launch.roll.level, 0);
  assert.deepEqual(launch.cues, [{ kind: "wheels", gain: 0.5 }]);

  // Staying airborne does not re-trigger wheels cue.
  const midAir = stepSkateAudio(state, {
    riding: true,
    airborne: true,
    speed: 0,
    lip: 0,
    grade: "perfect",
    trickOnLip: true,
  });
  assert.deepEqual(midAir.cues, []);

  // Touching down onto the next pass (lip 1): landing cue plays, rolling resumes.
  const land = stepSkateAudio(state, {
    riding: true,
    airborne: false,
    speed: 0.3,
    lip: 1,
    grade: "perfect",
    trickOnLip: true,
  });
  assert.ok(land.roll.level > 0);
  assert.deepEqual(land.cues, [{ kind: "land", gain: landingGain("perfect") }]);
});

test("stepSkateAudio silences the roll on bail and resets cleanly on stop or leave", () => {
  const state = newSkateAudioState();
  stepSkateAudio(state, {
    riding: true,
    airborne: false,
    speed: 0.8,
    lip: 0,
    grade: null,
    trickOnLip: false,
  });

  // Bailing a trick silences the rolling loop.
  const bailed = stepSkateAudio(state, {
    riding: true,
    airborne: false,
    speed: 0.8,
    lip: 0,
    grade: "bail",
    trickOnLip: true,
  });
  assert.equal(bailed.roll.level, 0);

  // Stopping the run clears state and keeps output silent.
  const stopped = stepSkateAudio(state, {
    riding: false,
    airborne: false,
    speed: 0.5,
    lip: 0,
    grade: null,
    trickOnLip: false,
  });
  assert.equal(stopped.roll.level, 0);
  assert.equal(state.riding, false);

  // Leaving the venue explicitly resets latched state.
  stepSkateAudio(state, {
    riding: true,
    airborne: true,
    speed: 0,
    lip: 2,
    grade: "good",
    trickOnLip: true,
  });
  assert.deepEqual(resetSkateAudio(state), { level: 0, rate: 0.78 });
  assert.equal(state.riding, false);
  assert.equal(state.airborne, false);
  assert.equal(state.launchedLip, null);
  assert.equal(state.landedLip, null);
});
