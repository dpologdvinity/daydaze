// Unit tests for Ferris wheel and coaster mechanical audio logic, distance
// falloff, ride state start/stop cues, and shared SFX bus lifecycle.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { getSharedAudioBus, resetSharedAudioBusForTests } from "./audioBus.ts";
import { toAudioContext } from "./fakeAudioContext.ts";
import {
  BOARDWALK_FERRIS_RANGE,
  COASTER_PEAK_GAIN,
  COASTER_RANGE,
  FERRIS_PEAK_GAIN,
  FerrisMotorLoop,
  PARK_FERRIS_RANGE,
  coasterLoopParams,
  ferrisMotorParams,
  playRideCue,
  rideCueFor,
  rideGain,
} from "./rideAudio.ts";

function installFakeAudio() {
  const previous: unknown = Reflect.get(globalThis, "AudioContext");
  const starts: number[] = [];
  const stops: number[] = [];
  const gainTargets: number[] = [];
  const freqTargets: number[] = [];
  const param = (sink?: number[]) => ({
    value: 0,
    setValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: (v: number) => sink?.push(v),
  });
  const makeNode = () => ({
    type: "",
    buffer: null,
    connect: (target: unknown) => target,
    disconnect: () => {},
    gain: param(gainTargets),
    frequency: param(freqTargets),
    start: () => starts.push(1),
    stop: () => stops.push(1),
  });
  const fake = {
    currentTime: 2,
    state: "running",
    sampleRate: 48000,
    destination: {},
    createGain: makeNode,
    createOscillator: makeNode,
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
    gainTargets,
    freqTargets,
    restore() {
      resetSharedAudioBusForTests();
      Reflect.set(globalThis, "AudioContext", previous);
    },
  };
}

test("coaster-track.ogg recording ships in public/audio/", () => {
  assert.ok(
    existsSync(
      new URL("../../public/audio/coaster-track.ogg", import.meta.url),
    ),
  );
});

test("rideGain applies smooth quadratic distance falloff and clamps edges", () => {
  assert.equal(rideGain(0, 40, 0.2), 0.2);
  assert.equal(rideGain(20, 40, 0.2), 0.05);
  assert.equal(rideGain(40, 40, 0.2), 0);
  assert.equal(rideGain(100, 40, 0.2), 0);
  assert.equal(rideGain(-1, 40, 0.2), 0);
  assert.equal(rideGain(Number.NaN, 40, 0.2), 0);
  assert.equal(rideGain(10, 0, 0.2), 0);
});

test("rideCueFor fires start on entering riding and stop on leaving riding", () => {
  assert.equal(rideCueFor("idle", "boarding"), null);
  assert.equal(rideCueFor("boarding", "riding"), "start");
  assert.equal(rideCueFor("riding", "riding"), null);
  assert.equal(rideCueFor("riding", "exiting"), "stop");
  assert.equal(rideCueFor("riding", "idle"), "stop");
  assert.equal(rideCueFor("exiting", "idle"), null);
});

test("coasterLoopParams reflects riding state, proximity and calm mode", () => {
  assert.deepEqual(
    coasterLoopParams(COASTER_RANGE, COASTER_RANGE + 5, null, false),
    { level: 0, rate: 1 },
  );
  const nearComet = coasterLoopParams(0, COASTER_RANGE, null, false);
  assert.ok(nearComet.level > 0 && nearComet.level < COASTER_PEAK_GAIN);
  assert.equal(nearComet.rate, 0.96);
  const nearStar = coasterLoopParams(COASTER_RANGE, 0, null, false);
  assert.ok(nearStar.level > nearComet.level);
  assert.equal(nearStar.rate, 1.1);
  assert.equal(coasterLoopParams(10, 10, "starlight", false).rate, 1.18);
  assert.equal(coasterLoopParams(10, 10, "starlight", true).rate, 0.85);
  assert.equal(coasterLoopParams(10, 10, "coaster", true).rate, 0.8);
  const reusedCoaster = { level: 99, rate: 99 };
  assert.equal(
    coasterLoopParams(
      COASTER_RANGE,
      COASTER_RANGE + 5,
      null,
      false,
      reusedCoaster,
    ),
    reusedCoaster,
  );
  assert.deepEqual(reusedCoaster, { level: 0, rate: 1 });
});

test("ferrisMotorParams silences when stopped or out of range", () => {
  assert.equal(
    ferrisMotorParams(0, BOARDWALK_FERRIS_RANGE, false, false, 1).level,
    0,
  );
  assert.equal(
    ferrisMotorParams(0, BOARDWALK_FERRIS_RANGE, false, true, 0).level,
    0,
  );
  assert.equal(
    ferrisMotorParams(
      BOARDWALK_FERRIS_RANGE,
      BOARDWALK_FERRIS_RANGE,
      false,
      true,
      1,
    ).level,
    0,
  );
  const riding = ferrisMotorParams(
    PARK_FERRIS_RANGE,
    PARK_FERRIS_RANGE,
    true,
    true,
    1,
  );
  assert.equal(riding.level, FERRIS_PEAK_GAIN * 1.2);
  const reusedFerris = { level: 99, freq: 99 };
  assert.equal(
    ferrisMotorParams(
      BOARDWALK_FERRIS_RANGE,
      BOARDWALK_FERRIS_RANGE,
      false,
      true,
      1,
      reusedFerris,
    ),
    reusedFerris,
  );
  assert.equal(reusedFerris.level, 0);
});

test("FerrisMotorLoop and playRideCue route through shared SFX bus and tear down cleanly", () => {
  const audio = installFakeAudio();
  try {
    const motor = new FerrisMotorLoop();
    motor.update(0.05, 62);
    assert.equal(audio.starts.length, 2); // hum + lfo
    assert.equal(audio.gainTargets.at(-1), 0.05);
    assert.equal(audio.freqTargets.at(-1), 62);

    getSharedAudioBus().setSfxMuted(true);
    assert.equal(getSharedAudioBus().getSfxGainValue(), 0);
    getSharedAudioBus().setSfxMuted(false);
    assert.equal(getSharedAudioBus().getSfxGainValue(), 1);

    motor.update(0, 62);
    assert.equal(audio.stops.length, 2);

    playRideCue("start");
    playRideCue("stop");
    assert.equal(audio.starts.length, 6); // 2 *(osc + noise)

    audio.fake.state = "suspended";
    motor.update(0.05, 62);
    playRideCue("start");
    assert.equal(audio.starts.length, 6);
    motor.stop();
  } finally {
    audio.restore();
  }
});
