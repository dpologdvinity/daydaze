// The derby horn and sale chime stay silent without Web Audio and synthesize
// audio when an AudioContext is running.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resetSharedAudioBusForTests } from "./audioBus.ts";
import {
  playDerbyHorn,
  playGardenChore,
  playSaleChime,
} from "./cozyLoopsSound.ts";
import { toAudioContext } from "./fakeAudioContext.ts";

function makeFakeAudioContext(state: AudioContextState = "running") {
  const param = () => ({
    value: 0,
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
  });
  const node = () => {
    const n = {
      type: "",
      frequency: param(),
      Q: param(),
      gain: param(),
      connect: () => n,
      disconnect: () => {},
      start: () => {},
      stop: () => {},
    };
    return n;
  };
  return toAudioContext({
    currentTime: 0,
    sampleRate: 44100,
    state,
    destination: {},
    createGain: () => node(),
    createBiquadFilter: () => node(),
    createOscillator: () => node(),
    resume: () => Promise.resolve(),
    close: () => Promise.resolve(),
  });
}

test("derby horn and sale chime are silent without Web Audio", () => {
  resetSharedAudioBusForTests();
  assert.equal(playDerbyHorn(), false);
  assert.equal(playSaleChime(), false);
});

test("derby horn and sale chime synthesize when AudioContext is running", () => {
  const prev = Reflect.get(globalThis, "AudioContext");
  try {
    Reflect.set(
      globalThis,
      "AudioContext",
      class {
        constructor() {
          return makeFakeAudioContext();
        }
      },
    );
    resetSharedAudioBusForTests();
    assert.equal(playDerbyHorn(), true);
    assert.equal(playSaleChime(), true);
  } finally {
    if (prev === undefined) {
      Reflect.deleteProperty(globalThis, "AudioContext");
    } else {
      Reflect.set(globalThis, "AudioContext", prev);
    }
    resetSharedAudioBusForTests();
  }
});

test("garden chore recordings play only when Web Audio is running", async () => {
  const prev = Reflect.get(globalThis, "AudioContext");
  const moves = ["farm-plant", "farm-water", "farm-harvest"] as const;
  try {
    Reflect.deleteProperty(globalThis, "AudioContext");
    resetSharedAudioBusForTests();
    for (const move of moves) assert.equal(playGardenChore(move), false);

    Reflect.set(
      globalThis,
      "AudioContext",
      class {
        constructor() {
          return makeFakeAudioContext("suspended");
        }
      },
    );
    resetSharedAudioBusForTests();
    for (const move of moves) assert.equal(playGardenChore(move), false);

    Reflect.set(
      globalThis,
      "AudioContext",
      class {
        constructor() {
          return makeFakeAudioContext();
        }
      },
    );
    resetSharedAudioBusForTests();
    for (const move of moves) assert.equal(playGardenChore(move), true);
    // File playback is best-effort in this Node environment, without browser URLs.
    await Promise.resolve();
  } finally {
    if (prev === undefined) {
      Reflect.deleteProperty(globalThis, "AudioContext");
    } else {
      Reflect.set(globalThis, "AudioContext", prev);
    }
    resetSharedAudioBusForTests();
  }
});
