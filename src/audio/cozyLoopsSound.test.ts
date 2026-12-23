// The derby horn and sale chime stay silent without Web Audio and synthesize
// audio when an AudioContext is running.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resetSharedAudioBusForTests } from "./audioBus.ts";
import { playDerbyHorn, playSaleChime } from "./cozyLoopsSound.ts";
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
