// Tests for mini-golf procedural Web Audio synthesis: strike, rail/bumper
// impacts, cup drop, looping turf roll, shared SFX bus mute/volume, and
// safe degradation when audio is unavailable.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createGolfRollLoop,
  MIN_ROLL_SPEED,
  playCupDrop,
  playGolfImpact,
  playPuttStrike,
} from "./minigolfAudio.ts";
import { getSharedAudioBus, resetSharedAudioBusForTests } from "./audioBus.ts";
import { withRunningAudio } from "./recordingContext.ts";

test("mini-golf audio cues return false and roll loop no-ops without AudioContext", () => {
  const prev = Reflect.get(globalThis, "AudioContext");
  try {
    Reflect.set(globalThis, "AudioContext", undefined);
    resetSharedAudioBusForTests();
    assert.equal(playPuttStrike(0.5), false);
    assert.equal(playGolfImpact("rail", 2), false);
    assert.equal(playGolfImpact("bumper", 2), false);
    assert.equal(playCupDrop(), false);
    const loop = createGolfRollLoop();
    loop.setSpeed(2);
    loop.setSpeed(0);
    loop.stop();
  } finally {
    Reflect.set(globalThis, "AudioContext", prev);
    resetSharedAudioBusForTests();
  }
});

test("strike, rail hit, bumper hit and cup drop synthesize on the shared SFX bus", () => {
  withRunningAudio((rec) => {
    const bus = getSharedAudioBus();
    bus.setMasterVolume(0.75);
    assert.equal(bus.getMasterVolume(), 0.75);
    assert.equal(bus.getSfxGainValue(), 1);
    bus.setSfxMuted(true);
    assert.equal(bus.getSfxGainValue(), 0);
    bus.setSfxMuted(false);
    assert.equal(bus.getSfxGainValue(), 1);

    assert.equal(playPuttStrike(Number.NaN), true);
    const afterStrike = rec.started;
    assert.ok(afterStrike >= 3);

    assert.equal(playPuttStrike(1), true);
    assert.ok(rec.started > afterStrike);

    const beforeRail = rec.started;
    assert.equal(playGolfImpact("rail", 3), true);
    assert.ok(rec.started > beforeRail);

    const beforeBumper = rec.started;
    assert.equal(playGolfImpact("bumper", 3), true);
    assert.ok(rec.started > beforeBumper);

    const beforeDrop = rec.started;
    assert.equal(playCupDrop(), true);
    assert.ok(rec.started >= beforeDrop + 5);
  });
});

test("roll loop starts lazily, updates gain/filter without reallocating, fades at low speed, and stops cleanly", () => {
  withRunningAudio((rec) => {
    const loop = createGolfRollLoop();

    // Below threshold before starting: should not allocate a source.
    loop.setSpeed(0);
    loop.setSpeed(MIN_ROLL_SPEED / 2);
    loop.setSpeed(Number.NaN);
    assert.equal(rec.started, 0);

    // Above threshold: starts one looping buffer source.
    loop.setSpeed(3);
    assert.equal(rec.started, 1);
    const bufferSources = rec.nodes.filter((n) => n.loop);
    assert.equal(bufferSources.length, 1);

    // Repeated updates reuse the same buffer source (zero extra allocations).
    loop.setSpeed(1.5);
    loop.setSpeed(5.5);
    assert.equal(rec.started, 1);

    // Dropping below threshold keeps the node stopped down gently until stop().
    loop.setSpeed(0.01);
    assert.equal(rec.stopped, 0);

    // stop() stops the source once and is idempotent.
    loop.stop();
    assert.equal(rec.stopped, 1);
    const activeSource = bufferSources[0];
    assert.equal(typeof activeSource.onended, "function");
    activeSource.onended?.();
    loop.stop();
    assert.equal(rec.stopped, 1);

    // Can restart cleanly for the next putt.
    loop.setSpeed(2);
    assert.equal(rec.started, 2);
    loop.stop();
    assert.equal(rec.stopped, 2);
  });
});

test("roll loop stops and skips starting when document becomes hidden", () => {
  const prevDoc = Reflect.get(globalThis, "document");
  const listeners = new Map<string, Set<() => void>>();
  const fakeDoc = {
    hidden: false,
    addEventListener(type: string, fn: () => void) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener(type: string, fn: () => void) {
      listeners.get(type)?.delete(fn);
    },
  };
  try {
    Reflect.set(globalThis, "document", fakeDoc);
    withRunningAudio((rec) => {
      const loop = createGolfRollLoop();
      loop.setSpeed(2);
      assert.equal(rec.started, 1);
      assert.equal(listeners.get("visibilitychange")?.size, 1);

      // Visible change does not stop the loop.
      fakeDoc.hidden = false;
      for (const fn of listeners.get("visibilitychange") ?? []) fn();
      assert.equal(rec.stopped, 0);

      // Hiding the document stops the loop and removes the listener.
      fakeDoc.hidden = true;
      for (const fn of listeners.get("visibilitychange") ?? []) fn();
      assert.equal(rec.stopped, 1);
      assert.equal(listeners.get("visibilitychange")?.size, 0);

      // Starting while hidden is a no-op.
      loop.setSpeed(3);
      assert.equal(rec.started, 1);
    });
  } finally {
    Reflect.set(globalThis, "document", prevDoc);
  }
});

test("roll loop tolerates errors from broken AudioContext nodes on start and stop", () => {
  const prev = Reflect.get(globalThis, "AudioContext");
  try {
    const makeParam = () => ({
      value: 1,
      setValueAtTime: () => {},
      linearRampToValueAtTime: () => {},
      exponentialRampToValueAtTime: () => {},
      setTargetAtTime: () => {},
      cancelScheduledValues: () => {},
    });
    const brokenNode = () => ({
      type: "",
      loop: false,
      buffer: null,
      gain: makeParam(),
      frequency: makeParam(),
      Q: makeParam(),
      connect: (t: unknown) => t,
      disconnect: () => {
        throw new Error("disconnect boom");
      },
      start: () => {},
      stop: () => {
        throw new Error("stop boom");
      },
    });
    let failSource = false;
    Reflect.set(
      globalThis,
      "AudioContext",
      class {
        currentTime = 0;
        sampleRate = 8000;
        state = "running";
        destination = {};
        createGain = () => brokenNode();
        createBiquadFilter = () => brokenNode();
        createOscillator = () => brokenNode();
        createBuffer = (_c: number, len: number) => ({
          getChannelData: () => new Float32Array(len),
        });
        createBufferSource = () => {
          if (failSource) throw new Error("source boom");
          return brokenNode();
        };
      },
    );
    resetSharedAudioBusForTests();

    const loop = createGolfRollLoop();
    failSource = true;
    loop.setSpeed(2);
    failSource = false;
    loop.setSpeed(2);
    loop.stop();
  } finally {
    Reflect.set(globalThis, "AudioContext", prev);
    resetSharedAudioBusForTests();
  }
});
