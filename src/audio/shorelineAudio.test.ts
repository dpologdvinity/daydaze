// Pure and packaged-asset tests for shoreline entry, wading, wet sand, and swim strokes.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import {
  createShorelineTracker,
  playShorelineCue,
  shorelineCueFor,
  shorelineSurface,
  shorelineTransition,
  SWIM_STROKE_METRES,
  swimStrokeCue,
} from "./shorelineAudio.ts";
import { SHORELINE_SOUND_IDS } from "./soundIds.ts";

test("shorelineTransition ignores initial state and steady state", () => {
  assert.equal(shorelineTransition(null, "dry"), null);
  assert.equal(shorelineTransition(null, "wade"), null);
  assert.equal(shorelineTransition(null, "swim"), null);
  assert.equal(shorelineTransition("dry", "dry"), null);
  assert.equal(shorelineTransition("wade", "wade"), null);
  assert.equal(shorelineTransition("swim", "swim"), null);
});

test("shorelineTransition classifies enter and exit changes", () => {
  assert.equal(shorelineTransition("dry", "wade"), "enter-wade");
  assert.equal(shorelineTransition("wade", "swim"), "enter-swim");
  assert.equal(shorelineTransition("dry", "swim"), "enter-swim");
  assert.equal(shorelineTransition("swim", "wade"), "exit-swim");
  assert.equal(shorelineTransition("swim", "dry"), "exit-swim");
  assert.equal(shorelineTransition("wade", "dry"), "exit-wade");
});

test("shorelineCueFor maps every transition to a valid SFX cue", () => {
  assert.deepEqual(shorelineCueFor("enter-wade"), {
    id: "waterpark-splash",
    gain: 0.38,
    rate: 1.08,
    fallbackSplash: 0.35,
  });
  assert.deepEqual(shorelineCueFor("enter-swim"), {
    id: "shoreline-entry",
    gain: 0.62,
    rate: 0.96,
    fallbackSplash: 0.75,
  });
  assert.deepEqual(shorelineCueFor("exit-swim"), {
    id: "splash",
    gain: 0.34,
    rate: 1.12,
    fallbackSplash: 0.3,
  });
  assert.deepEqual(shorelineCueFor("exit-wade"), {
    id: "splash",
    gain: 0.22,
    rate: 1.22,
    fallbackSplash: 0.2,
  });
});

test("shorelineSurface separates dry sand, wet surf-line sand, wading, and swimming", () => {
  assert.equal(shorelineSurface(0, "dry"), "sand");
  assert.equal(shorelineSurface(0.05, "dry"), "puddle");
  assert.equal(shorelineSurface(0.11, "dry"), "puddle");
  assert.equal(shorelineSurface(0.3, "wade"), "puddle");
  assert.equal(shorelineSurface(1.2, "swim"), null);
});

test("createShorelineTracker emits transitions once and pulses swim bubbles only while moving", () => {
  const tracker = createShorelineTracker();
  // Spawning on dry sand is silent.
  assert.equal(tracker.step("dry", false, 0, false), null);
  // Standing still in any state never repeats a splash.
  assert.equal(tracker.step("dry", false, 0, false), null);
  // Entering shallow water plays enter-wade once.
  assert.equal(
    tracker.step("wade", true, 0.2, false),
    shorelineCueFor("enter-wade"),
  );
  assert.equal(tracker.step("wade", false, 0, false), null);
  assert.equal(tracker.step("wade", true, 1.0, false), null);
  // Crossing into deep water plays shoreline-entry once.
  assert.equal(
    tracker.step("swim", true, 0.2, false),
    shorelineCueFor("enter-swim"),
  );
  // Standing/treading still at the surface produces no swim-stroke bubbles.
  assert.equal(tracker.step("swim", false, 0, false), null);
  assert.equal(tracker.step("swim", false, 5, false), null);
  // Moving accumulates distance until a swim-stroke bubble cue fires.
  assert.equal(
    tracker.step("swim", true, SWIM_STROKE_METRES * 0.5, false),
    null,
  );
  const strokeA = tracker.step("swim", true, SWIM_STROKE_METRES * 0.6, false);
  assert.equal(strokeA, swimStrokeCue(false));
  const strokeB = tracker.step("swim", true, SWIM_STROKE_METRES, false);
  assert.equal(strokeB, swimStrokeCue(true));
  // Exiting swim -> wade -> dry plays exit cues once each.
  assert.equal(
    tracker.step("wade", true, 0.3, false),
    shorelineCueFor("exit-swim"),
  );
  assert.equal(
    tracker.step("dry", true, 0.3, false),
    shorelineCueFor("exit-wade"),
  );
  assert.equal(tracker.step("dry", false, 0, false), null);
});

test("createShorelineTracker stays silent while diving and resets cleanly", () => {
  const tracker = createShorelineTracker();
  assert.equal(tracker.step("swim", true, 2, true), null);
  // Leaving dive mode re-seeds without playing a spurious splash.
  assert.equal(tracker.step("dry", false, 0, false), null);
  assert.equal(tracker.step("wade", true, 0.2, false)?.id, "waterpark-splash");
  tracker.reset();
  // After reset (teleport / unmount), the next state is treated as initial.
  assert.equal(tracker.step("swim", true, 2, false), null);
});

test("packaged shoreline Ogg Opus clips exist and playShorelineCue fails silently without AudioContext", () => {
  for (const id of SHORELINE_SOUND_IDS) {
    assert.ok(existsSync(`public/audio/${id}.ogg`), `${id}.ogg`);
  }
  assert.equal(playShorelineCue(shorelineCueFor("enter-swim")), false);
  assert.equal(playShorelineCue(swimStrokeCue(false)), false);
});
