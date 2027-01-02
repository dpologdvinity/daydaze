// Heist sound cues: each plays on a working AudioContext and returns false
// without throwing when Web Audio is unavailable.
import assert from "node:assert/strict";
import test from "node:test";
import { toAudioContext } from "./fakeAudioContext.ts";
import { playHeistSound, type HeistSound } from "./heistSounds.ts";

const SOUNDS: HeistSound[] = [
  "tumbler-tick",
  "tumbler-hit",
  "tumbler-miss",
  "safe-open",
  "keycard-lift",
  "alarm",
  "grapple",
];

function makeFakeAudioContext(): AudioContext {
  const param = () => ({
    value: 1,
    setValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
  });
  const node = () => ({
    type: "sine",
    frequency: param(),
    Q: param(),
    gain: param(),
    connect: () => {},
    start: () => {},
    stop: () => {},
  });
  return toAudioContext({
    currentTime: 0,
    sampleRate: 8000,
    state: "running",
    destination: {},
    createOscillator: node,
    createGain: node,
    createBiquadFilter: node,
    resume: () => Promise.resolve(),
  });
}

test("every heist sound plays on a working audio context", () => {
  const ctx = makeFakeAudioContext();
  for (const sound of SOUNDS) assert.equal(playHeistSound(sound, ctx), true);
});

test("heist sounds report false without audio and never throw", () => {
  for (const sound of SOUNDS) {
    assert.equal(playHeistSound(sound, null), false);
    assert.equal(playHeistSound(sound), false);
  }
  const broken = toAudioContext({
    get currentTime(): number {
      throw new Error("boom");
    },
  });
  assert.equal(playHeistSound("alarm", broken), false);
});
