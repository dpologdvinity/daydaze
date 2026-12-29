// Unit tests for Beachside bonfire crackle distance falloff, overlapping-fire
// capping, occasional wood pops, shared SFX bus mute/volume, and teardown.
import assert from "node:assert/strict";
import test from "node:test";
import { getSharedAudioBus, resetSharedAudioBusForTests } from "./audioBus.ts";
import {
  BONFIRE_PEAK_GAIN,
  BONFIRE_RANGE,
  BonfireCrackleLoop,
  bonfireDistanceGain,
  bonfireMixLevel,
} from "./bonfireAudio.ts";
import { toAudioContext } from "./fakeAudioContext.ts";

function installFakeAudio() {
  const previous: unknown = Reflect.get(globalThis, "AudioContext");
  const starts: number[] = [];
  const stops: number[] = [];
  const disconnects: number[] = [];
  const gainTargets: number[] = [];
  const param = (sink?: number[]) => ({
    value: 0,
    setValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: (v: number) => sink?.push(v),
  });
  const makeNode = () => ({
    type: "",
    buffer: null,
    loop: false,
    connect: (target: unknown) => target,
    disconnect: () => disconnects.push(1),
    gain: param(gainTargets),
    frequency: param(),
    Q: param(),
    start: () => starts.push(1),
    stop: () => stops.push(1),
  });
  const fake = {
    currentTime: 1,
    state: "running",
    sampleRate: 48000,
    destination: {},
    createGain: makeNode,
    createBiquadFilter: makeNode,
    createBufferSource: makeNode,
    createBuffer: (_c: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
    }),
    close: () => Promise.resolve(),
  };
  Reflect.set(
    globalThis,
    "AudioContext",
    class {
      constructor() {
        return toAudioContext(fake);
      }
    },
  );
  resetSharedAudioBusForTests();
  return {
    fake,
    starts,
    stops,
    disconnects,
    gainTargets,
    restore() {
      resetSharedAudioBusForTests();
      Reflect.set(globalThis, "AudioContext", previous);
    },
  };
}

test("bonfireDistanceGain applies smooth quadratic falloff and clamps invalid edges", () => {
  assert.equal(bonfireDistanceGain(0), BONFIRE_PEAK_GAIN);
  assert.equal(
    bonfireDistanceGain(BONFIRE_RANGE * 0.5),
    BONFIRE_PEAK_GAIN * 0.25,
  );
  assert.equal(bonfireDistanceGain(BONFIRE_RANGE), 0);
  assert.equal(bonfireDistanceGain(BONFIRE_RANGE + 10), 0);
  assert.equal(bonfireDistanceGain(-5), 0);
  assert.equal(bonfireDistanceGain(Number.NaN), 0);
  assert.equal(bonfireDistanceGain(5, 0), 0);
  assert.equal(bonfireDistanceGain(5, 20, 0), 0);
});

test("bonfireMixLevel caps overlapping fires at peak gain and silences out of range", () => {
  const overlapping: readonly (readonly [number, number])[] = [
    [10, 20],
    [10, 20],
    [10.2, 20.1],
  ];
  assert.equal(bonfireMixLevel(10, 20, overlapping), BONFIRE_PEAK_GAIN);

  // Two fires at half range stay quieter than one fire directly underfoot.
  const twoHalf: readonly (readonly [number, number])[] = [
    [-12, 0],
    [12, 0],
  ];
  const mid = bonfireMixLevel(0, 0, twoHalf);
  assert.ok(mid > BONFIRE_PEAK_GAIN * 0.25);
  assert.ok(mid < BONFIRE_PEAK_GAIN * 0.5);

  // Leaving the beach / empty list / NaN coordinates yield 0.
  assert.equal(bonfireMixLevel(10 + BONFIRE_RANGE + 1, 20, overlapping), 0);
  assert.equal(bonfireMixLevel(0, 0, []), 0);
  assert.equal(bonfireMixLevel(Number.NaN, 0, overlapping), 0);
});

test("BonfireCrackleLoop routes through shared SFX bus, triggers pops, and tears down cleanly", () => {
  const audio = installFakeAudio();
  try {
    // Fixed rng = 0.5 -> first pop fires deterministically at 1.25 s.
    const loop = new BonfireCrackleLoop(() => 0.5);
    assert.equal(loop.isActive(), false);

    loop.update(BONFIRE_PEAK_GAIN * 0.5, 0.1);
    assert.equal(loop.isActive(), true);
    assert.equal(audio.starts.length, 1); // continuous crackle loop
    assert.equal(audio.gainTargets.at(-1), BONFIRE_PEAK_GAIN * 0.5);

    // Mute/volume go through the shared AudioBus SFX gain.
    const bus = getSharedAudioBus();
    bus.setSfxMuted(true);
    assert.equal(bus.getSfxGainValue(), 0);
    bus.setSfxMuted(false);
    bus.setMasterVolume(0.4);
    assert.equal(bus.getMasterVolume(), 0.4);
    assert.equal(bus.getSfxGainValue(), 1);

    // Advancing past the pop timer fires a one-shot wood pop.
    loop.update(BONFIRE_PEAK_GAIN * 0.5, 1.5);
    assert.equal(audio.starts.length, 2);

    // Leaving range tears down playback and disconnects nodes.
    loop.update(0, 0.016);
    assert.equal(loop.isActive(), false);
    assert.equal(audio.stops.length, 2); // loop stop + pop stop
    assert.ok(audio.disconnects.length >= 3); // source, filter, gain

    // Calling stop again is a safe no-op.
    loop.stop();
    assert.equal(loop.isActive(), false);

    // Suspended AudioContext does not start playback.
    audio.fake.state = "suspended";
    loop.update(BONFIRE_PEAK_GAIN, 0.5);
    assert.equal(loop.isActive(), false);
    assert.equal(audio.starts.length, 2);
  } finally {
    audio.restore();
  }
});
