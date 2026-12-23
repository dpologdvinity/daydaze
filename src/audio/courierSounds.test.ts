// Courier cues use the shared audio bus and stay safe before audio unlock.
import assert from "node:assert/strict";
import test from "node:test";
import { resetSharedAudioBusForTests } from "./audioBus.ts";
import { toAudioContext } from "./fakeAudioContext.ts";
import { playCourierCue } from "./courierSounds.ts";

test("every courier cue is silent when Web Audio is unavailable", () => {
  resetSharedAudioBusForTests();
  for (const cue of [
    "accepted",
    "damage",
    "warning",
    "delivered",
    "failed",
  ] as const)
    assert.equal(playCourierCue(cue), false);
});

test("courier cues schedule distinct tones and a cargo rattle", () => {
  const frequencies: number[] = [];
  let stops = 0;
  let noises = 0;
  const node = () => {
    const n = {
      connect: (target: unknown) => target ?? n,
      disconnect: () => {},
      gain: {
        value: 1,
        setValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
      },
      frequency: {
        setValueAtTime: (frequency: number) => frequencies.push(frequency),
      },
      Q: { setValueAtTime: () => {} },
      start: () => {},
      stop: () => {
        stops++;
      },
    };
    return n;
  };
  const previous = Reflect.get(globalThis, "AudioContext");
  try {
    Reflect.set(
      globalThis,
      "AudioContext",
      class {
        constructor() {
          return toAudioContext({
            currentTime: 0,
            state: "running",
            sampleRate: 44100,
            destination: {},
            createGain: node,
            createOscillator: node,
            createBiquadFilter: node,
            createBuffer: () => ({
              getChannelData: () => new Float32Array(88200),
            }),
            createBufferSource: () => {
              noises++;
              return node();
            },
            resume: () => Promise.resolve(),
            close: () => Promise.resolve(),
          });
        }
      },
    );
    resetSharedAudioBusForTests();
    assert.equal(playCourierCue("accepted"), true);
    assert.deepEqual(frequencies, [697, 1209, 770, 1336]);
    assert.equal(stops, 4);
    frequencies.length = 0;
    assert.equal(playCourierCue("damage"), true);
    assert.equal(noises, 2);
    assert.ok(stops >= 8);
    for (const cue of ["warning", "delivered", "failed"] as const) {
      frequencies.length = 0;
      assert.equal(playCourierCue(cue), true);
      assert.ok(frequencies.length >= 2);
    }
  } finally {
    Reflect.set(globalThis, "AudioContext", previous);
    resetSharedAudioBusForTests();
  }
});
