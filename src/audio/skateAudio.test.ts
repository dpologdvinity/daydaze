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

test("landingGain scales by trick grade with a soft plain landing", () => {
  assert.equal(landingGain("bail"), 0.9);
  assert.equal(landingGain("perfect"), 0.85);
  assert.equal(landingGain("good"), 0.7);
  assert.equal(landingGain(null), 0.55);
});

test("pipeSpeedAt peaks in the flat bottom and is zero at the lips and in the air", () => {
  assert.equal(pipeSpeedAt(0), 0);
  assert.ok(pipeSpeedAt(PASS / 2) > 0.99);
  assert.equal(pipeSpeedAt(PASS + 0.1), 0);
  assert.equal(pipeSpeedAt(PASS + AIR + PASS / 2) > 0.99, true);
  assert.equal(pipeSpeedAt(-1), 0);
});

test("stepSkateAudio reuses output objects and preserves the launch grade on touchdown", () => {
  const state = newSkateAudioState();
  const rollRef = state.roll;
  const cuesRef = state.cues;
  const cue0Ref = state.cues[0];

  // Not riding: silent, no cues, same object references.
  const idle = stepSkateAudio(state, false, false, 0.8, 0, null, false);
  assert.equal(idle, state);
  assert.equal(idle.roll, rollRef);
  assert.equal(idle.cues, cuesRef);
  assert.deepEqual(idle.roll, { level: 0, rate: 0.78 });
  assert.equal(idle.cueCount, 0);

  // Rolling down the ramp.
  const rolling = stepSkateAudio(state, true, false, 0.7, 0, null, false);
  assert.equal(rolling.roll, rollRef);
  assert.equal(rolling.cues, cuesRef);
  assert.ok(rolling.roll.level > 0);
  assert.equal(rolling.cueCount, 0);

  // Launching off lip 0 with a trick: roll stops, wheels spin cue plays once.
  const launch = stepSkateAudio(state, true, true, 0, 0, "perfect", true);
  assert.equal(launch.roll.level, 0);
  assert.equal(launch.cueCount, 1);
  assert.equal(launch.cues[0], cue0Ref);
  assert.deepEqual(launch.cues[0], { kind: "wheels", gain: 0.5 });

  // Staying airborne does not re-trigger wheels cue.
  const midAir = stepSkateAudio(state, true, true, 0, 0, "perfect", true);
  assert.equal(midAir.cueCount, 0);

  // Touching down onto the next pass (lip 1): `trickOnLip` is false for lip 1,
  // yet landing still uses the grade captured at launch from lip 0.
  const land = stepSkateAudio(state, true, false, 0.3, 1, "perfect", false);
  assert.ok(land.roll.level > 0);
  assert.equal(land.cueCount, 1);
  assert.equal(land.cues[0], cue0Ref);
  assert.deepEqual(land.cues[0], {
    kind: "land",
    gain: landingGain("perfect"),
  });

  // Next launch with no trick plays softer wheels cue and ignores stale grade.
  const plainLaunch = stepSkateAudio(state, true, true, 0, 1, "perfect", false);
  assert.equal(plainLaunch.cueCount, 1);
  assert.deepEqual(plainLaunch.cues[0], { kind: "wheels", gain: 0.3 });

  const plainLand = stepSkateAudio(
    state,
    true,
    false,
    0.3,
    2,
    "perfect",
    false,
  );
  assert.equal(plainLand.cueCount, 1);
  assert.deepEqual(plainLand.cues[0], {
    kind: "land",
    gain: landingGain(null),
  });
});

test("stepSkateAudio updates the launch grade when a trick is pressed just after takeoff", () => {
  const state = newSkateAudioState();
  stepSkateAudio(state, true, false, 0.5, 0, null, false);

  // Takeoff happens before the late press.
  const launch = stepSkateAudio(state, true, true, 0, 0, null, false);
  assert.equal(launch.cueCount, 1);
  assert.deepEqual(launch.cues[0], { kind: "wheels", gain: 0.3 });

  // Press lands while still airborne on lip 0.
  const late = stepSkateAudio(state, true, true, 0, 0, "good", true);
  assert.equal(late.cueCount, 0);

  // Touchdown on lip 1 uses the late press's "good" grade.
  const land = stepSkateAudio(state, true, false, 0.3, 1, "good", false);
  assert.equal(land.cueCount, 1);
  assert.deepEqual(land.cues[0], { kind: "land", gain: landingGain("good") });
});

test("stepSkateAudio silences the roll on bail and resets cleanly on stop or leave", () => {
  const state = newSkateAudioState();
  stepSkateAudio(state, true, false, 0.8, 0, null, false);

  // Bailing a trick silences the rolling loop.
  const bailed = stepSkateAudio(state, true, false, 0.8, 0, "bail", true);
  assert.equal(bailed.roll.level, 0);

  // Stopping the run clears state and keeps output silent.
  const stopped = stepSkateAudio(state, false, false, 0.5, 0, null, false);
  assert.equal(stopped.roll.level, 0);
  assert.equal(state.riding, false);

  // Entering mid-air with a trick preserves that grade for touchdown.
  const midStart = stepSkateAudio(state, true, true, 0, 2, "good", true);
  assert.equal(midStart.cueCount, 0);
  const midLand = stepSkateAudio(state, true, false, 0.4, 3, "good", false);
  assert.equal(midLand.cueCount, 1);
  assert.deepEqual(midLand.cues[0], {
    kind: "land",
    gain: landingGain("good"),
  });

  // Leaving the venue explicitly resets latched state.
  stepSkateAudio(state, true, true, 0, 4, "bail", true);
  assert.deepEqual(resetSkateAudio(state), { level: 0, rate: 0.78 });
  assert.equal(state.riding, false);
  assert.equal(state.airborne, false);
  assert.equal(state.launchedLip, null);
  assert.equal(state.landedLip, null);
  assert.equal(state.launchedTrick, false);
  assert.equal(state.launchedGrade, null);
  assert.equal(state.cueCount, 0);
});
