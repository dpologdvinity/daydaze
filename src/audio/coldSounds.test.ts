// Cold sound effects: sneeze, mild/severe cough, and sniffle synthesis
// safely route through the shared audio bus and handle silent contexts.
import assert from "node:assert/strict";
import test from "node:test";
import { resetSharedAudioBusForTests } from "./audioBus.ts";
import {
  COLD_SOUND_IDS,
  playCough,
  playNoseBlow,
  playSneeze,
  playSneezeBuildUp,
  playSniffle,
  preloadColdSounds,
} from "./coldSounds.ts";
import { toAudioContext } from "./fakeAudioContext.ts";
import { unlockAudio } from "./worldSounds.ts";

function makeFakeAudioContext(counter: { nodes: number }) {
  const param = () => ({
    value: 1,
    setValueAtTime() {
      return this;
    },
    exponentialRampToValueAtTime() {
      return this;
    },
    linearRampToValueAtTime() {
      return this;
    },
  });
  const node = () => {
    counter.nodes++;
    const n = {
      connect: () => n,
      disconnect: () => undefined,
      start: () => undefined,
      stop: () => undefined,
      gain: param(),
      frequency: param(),
      Q: param(),
      type: "bandpass",
      buffer: null,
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
    createBiquadFilter: () => node(),
    createOscillator: () => node(),
    createBuffer: () => ({ getChannelData: () => new Float32Array(88200) }),
    resume: () => Promise.resolve(),
    close: () => Promise.resolve(),
  });
}

test("cold sounds stay silent and do not throw when audio is unavailable", () => {
  resetSharedAudioBusForTests();
  assert.doesNotThrow(() => playSneeze());
  assert.doesNotThrow(() => playCough(false));
  assert.doesNotThrow(() => playCough(true));
  assert.doesNotThrow(() => playSniffle());
  assert.doesNotThrow(() => playNoseBlow());
  assert.equal(COLD_SOUND_IDS.length, 15);
  assert.doesNotThrow(() => preloadColdSounds());
});

test("cold sounds emit noise bursts scaled by distance and skip far sources", () => {
  const counter = { nodes: 0 };
  const prev = Reflect.get(globalThis, "AudioContext");
  try {
    resetSharedAudioBusForTests();
    Reflect.set(
      globalThis,
      "AudioContext",
      class {
        constructor() {
          return makeFakeAudioContext(counter);
        }
      },
    );
    unlockAudio();

    const before = counter.nodes;
    playSneezeBuildUp(0);
    assert.ok(counter.nodes > before, "build-up should create audio nodes");
    const afterBuild = counter.nodes;
    playSneeze(0);
    playSneeze(0, true);
    playSneeze(0, false);
    assert.ok(counter.nodes > afterBuild, "sneeze should create audio nodes");

    const afterSneeze = counter.nodes;
    playCough(false, 0, false);
    const mildCount = counter.nodes - afterSneeze;
    assert.ok(mildCount > 0, "mild cough should create audio nodes");

    const afterMild = counter.nodes;
    playCough(true, 0, true);
    const severeCount = counter.nodes - afterMild;
    assert.ok(
      severeCount > mildCount,
      "severe cough should emit more bursts than mild",
    );

    const afterSevere = counter.nodes;
    playSniffle(0);
    assert.ok(counter.nodes > afterSevere, "sniffle should create audio nodes");
    const afterSniffle = counter.nodes;
    playNoseBlow(0);
    assert.ok(
      counter.nodes > afterSniffle,
      "nose blow should create audio nodes",
    );

    // Very distant sounds are skipped.
    const beforeFar = counter.nodes;
    playSneezeBuildUp(100);
    playSneeze(100);
    playCough(false, 100);
    playCough(true, 100);
    playSniffle(100);
    playNoseBlow(100);
    assert.equal(counter.nodes, beforeFar);
  } finally {
    resetSharedAudioBusForTests();
    if (prev === undefined) Reflect.deleteProperty(globalThis, "AudioContext");
    else Reflect.set(globalThis, "AudioContext", prev);
  }
});
