// The cozy hobby sounds stay silent without Web Audio and synthesize
// audio when an AudioContext is running.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resetSharedAudioBusForTests } from "./audioBus.ts";
import {
  playDerbyHorn,
  playSaleChime,
  playGardenChore,
} from "./cozyLoopsSound.ts";
import { toAudioContext } from "./fakeAudioContext.ts";

function makeFakeAudioContext() {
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
    state: "running",
    destination: {},
    createGain: () => node(),
    createBufferSource: () => node(),
    createBuffer: () => ({ getChannelData: () => new Float32Array(88200) }),
    createBiquadFilter: () => node(),
    createOscillator: () => node(),
    resume: () => Promise.resolve(),
    close: () => Promise.resolve(),
  });
}

test("cozy hobby sounds are silent without Web Audio", () => {
  resetSharedAudioBusForTests();
  assert.equal(playDerbyHorn(), false);
  assert.equal(playSaleChime(), false);
  assert.equal(playGardenChore("farm-plant"), false);
  assert.equal(playGardenChore("farm-water"), false);
  assert.equal(playGardenChore("farm-harvest"), false);
});

test("cozy hobby sounds synthesize when AudioContext is running", () => {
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
    assert.equal(playGardenChore("farm-plant"), true);
    assert.equal(playGardenChore("farm-water"), true);
    assert.equal(playGardenChore("farm-harvest"), true);
  } finally {
    if (prev === undefined) {
      Reflect.deleteProperty(globalThis, "AudioContext");
    } else {
      Reflect.set(globalThis, "AudioContext", prev);
    }
    resetSharedAudioBusForTests();
  }
});
