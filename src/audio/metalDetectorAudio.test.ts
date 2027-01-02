// Unit tests for metalDetectorAudio pure mapping and safe no-audio behavior.
import assert from "node:assert/strict";
import test from "node:test";
import {
  pingFrequencyForBand,
  playDetectorPing,
  playDigProbe,
  playTreasureFound,
} from "./metalDetectorAudio.ts";

test("pingFrequencyForBand rises monotonically with proximity and silences none", () => {
  assert.equal(pingFrequencyForBand("none"), null);
  const faint = pingFrequencyForBand("faint");
  const warm = pingFrequencyForBand("warm");
  const strong = pingFrequencyForBand("strong");
  const target = pingFrequencyForBand("target");
  assert.ok(
    faint !== null && warm !== null && strong !== null && target !== null,
  );
  assert.ok(faint > 0 && warm > faint && strong > warm && target > strong);
});

test("audio cues safely no-op when Web Audio is unavailable in Node", () => {
  assert.doesNotThrow(() => {
    playDetectorPing("none");
    playDetectorPing("target");
    playDigProbe(true);
    playDigProbe(false);
    playTreasureFound(true);
    playTreasureFound(false);
  });
});

test("working audio emits physical proximity, probe and discovery cues", async (t) => {
  const { getSharedAudioBus } = await import("./audioBus.ts");
  const { toAudioContext } = await import("./fakeAudioContext.ts");
  const pitches: number[] = [];
  const starts: number[] = [];
  const ctx = toAudioContext({
    currentTime: 10,
    destination: {},
    createOscillator: () => ({
      frequency: { setValueAtTime: (pitch: number) => pitches.push(pitch) },
      connect: () => {},
      start: (time: number) => starts.push(time),
      stop: () => {},
    }),
    createGain: () => ({
      gain: {
        setValueAtTime: () => {},
        linearRampToValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
      },
      connect: () => {},
    }),
  });
  const bus = getSharedAudioBus();
  t.mock.method(bus, "getContext", () => ctx);
  t.mock.method(bus, "getSfxDestination", () => ctx.destination);
  playDetectorPing("target");
  playDetectorPing("faint");
  playDigProbe(true);
  playDigProbe(false);
  playTreasureFound(true);
  playTreasureFound(false);
  assert.deepEqual(
    pitches,
    [1120, 520, 740, 988, 170, 523.25, 659.25, 783.99, 587.33, 783.99],
  );
  assert.equal(starts.length, pitches.length);
  assert.ok(starts.includes(10.16));
  t.mock.method(bus, "getSfxDestination", () => null);
  playDetectorPing("strong");
  assert.equal(pitches.length, 10);
});
