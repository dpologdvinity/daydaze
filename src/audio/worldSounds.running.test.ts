// worldSounds with a running (recording) fake AudioContext: every effect must
// return true, schedule at least one started source, and every started source
// must be stopped; loops must fade and stop on request.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resetSharedAudioBusForTests } from "./audioBus.ts";
import { toAudioContext } from "./fakeAudioContext.ts";
import * as world from "./worldSounds.ts";

type Rec = { started: number; stopped: number; created: string[] };

/** A context whose nodes accept any param and count start/stop calls. */
function makeRecordingContext(rec: Rec): AudioContext {
  const param = (v = 1) => ({
    value: v,
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: () => {},
    cancelScheduledValues: () => {},
  });
  const node = (kind: string) => {
    rec.created.push(kind);
    const n = {
      type: "",
      loop: false,
      buffer: null,
      gain: param(),
      frequency: param(440),
      Q: param(),
      detune: param(0),
      pan: param(0),
      connect: (target: unknown) => target ?? n,
      disconnect: () => {},
      start: () => {
        rec.started++;
      },
      stop: () => {
        rec.stopped++;
      },
    };
    return n;
  };
  return toAudioContext({
    currentTime: 0,
    sampleRate: 8000,
    state: "running",
    destination: {},
    createGain: () => node("gain"),
    createBufferSource: () => node("buffer"),
    createBiquadFilter: () => node("filter"),
    createOscillator: () => node("osc"),
    createStereoPanner: () => node("pan"),
    createDynamicsCompressor: () => node("comp"),
    createWaveShaper: () => node("shaper"),
    createBuffer: (_c: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    }),
    resume: () => Promise.resolve(),
    close: () => Promise.resolve(),
  });
}

function withRunningAudio(fn: (rec: Rec) => void): void {
  const prev = Reflect.get(globalThis, "AudioContext");
  const rec: Rec = { started: 0, stopped: 0, created: [] };
  try {
    Reflect.set(
      globalThis,
      "AudioContext",
      class {
        constructor() {
          return makeRecordingContext(rec);
        }
      },
    );
    resetSharedAudioBusForTests();
    fn(rec);
  } finally {
    Reflect.set(globalThis, "AudioContext", prev);
    resetSharedAudioBusForTests();
  }
}

test("every one-shot effect plays and schedules sources", () => {
  withRunningAudio((rec) => {
    const shots: Array<[string, () => boolean]> = [
      ["glide", () => world.playGlide()],
      ["whoosh", () => world.playWhoosh()],
      ["horn", () => world.playHorn()],
      ["screech", () => world.playScreech()],
      ["screech long", () => world.playScreech(2)],
      ["click", () => world.playClick()],
      ["fanfare0", () => world.playFanfare(0)],
      ["fanfare3", () => world.playFanfare(3)],
      ["firework", () => world.playFireworkBoom(2)],
      ["crash", () => world.playCrashBoom(2)],
      ["shell", () => world.playShellNote(3)],
      ["purr", () => world.playPurr(1)],
      ["bowl", () => world.playBowlRoll(1)],
      ["pins", () => world.playPinCrash(5)],
      ["sizzle", () => world.playSizzle()],
      ["chop", () => world.playChop()],
      ["gong", () => world.playGong()],
      ["stinger", () => world.playStinger()],
      ["creak", () => world.playCreak()],
      ["zap", () => world.playZap()],
      ["chime", () => world.playChime(2)],
      ["squirt", () => world.playSquirt()],
      ["splash small", () => world.playSplash(0.2)],
      ["splash big", () => world.playSplash(3)],
      ["thump", () => world.playThump(2)],
      ["cheer0", () => world.playCheer(0)],
      ["cheer1", () => world.playCheer(1)],
      ["cheer3", () => world.playCheer(3)],
      ["door", () => world.playDoorThunk()],
      ["can", () => world.playCanDrop()],
    ];
    for (const [name, play] of shots) {
      const before = rec.started;
      assert.equal(play(), true, name);
      assert.ok(rec.started > before, `${name} started a source`);
    }
    assert.ok(rec.stopped > 0);
  });
});

test("every ambience bed starts sources and its stopper stops them all", () => {
  withRunningAudio((rec) => {
    for (const kind of [
      "city",
      "beach",
      "aquarium",
      "rink",
      "haunted",
    ] as const) {
      const startedBefore = rec.started;
      const stoppedBefore = rec.stopped;
      const stop = world.startAmbience(kind);
      const started = rec.started - startedBefore;
      assert.ok(started >= 2, `${kind} started noise and LFO`);
      stop();
      assert.equal(rec.stopped - stoppedBefore, started, `${kind} stopped`);
    }
  });
});

test("ambience stop swallows an already-stopped source", () => {
  withRunningAudio(() => {
    const stop = world.startAmbience("city");
    // second stop on real nodes would throw; the fake never does, so just
    // prove it is callable repeatedly
    stop();
    assert.doesNotThrow(stop);
  });
});

test("engine hum starts two saws and fades both on stop", () => {
  withRunningAudio((rec) => {
    const stop = world.startEngineHum();
    assert.equal(rec.started, 2);
    stop();
    assert.equal(rec.stopped, 2);
  });
});

test("alarm bell and siren are distant loops that clamp level and stop", () => {
  withRunningAudio((rec) => {
    const bell = world.startAlarmBell();
    assert.ok(bell);
    assert.equal(rec.started, 3);
    bell.level(2);
    bell.level(-1);
    bell.stop();
    assert.equal(rec.stopped, 3);

    const siren = world.startSiren();
    assert.ok(siren);
    assert.equal(rec.started, 3 + 4);
    siren.level(0.5);
    siren.stop();
    assert.equal(rec.stopped, 3 + 4);
  });
});

test("unlockAudio resumes a suspended context only", () => {
  const prev = Reflect.get(globalThis, "AudioContext");
  let resumed = 0;
  try {
    Reflect.set(
      globalThis,
      "AudioContext",
      class {
        constructor() {
          return toAudioContext({
            currentTime: 0,
            state: "suspended",
            destination: {},
            createGain: () => ({
              gain: { value: 1, setValueAtTime: () => {} },
              connect: () => ({}),
            }),
            resume: () => {
              resumed++;
              return Promise.resolve();
            },
          });
        }
      },
    );
    resetSharedAudioBusForTests();
    world.unlockAudio();
    assert.ok(resumed >= 1);
    assert.equal(world.playClick(), false, "suspended context stays silent");
  } finally {
    Reflect.set(globalThis, "AudioContext", prev);
    resetSharedAudioBusForTests();
  }
});

test("a throwing AudioContext constructor leaves effects silent", () => {
  const prev = Reflect.get(globalThis, "AudioContext");
  try {
    Reflect.set(
      globalThis,
      "AudioContext",
      class {
        constructor() {
          throw new Error("no audio");
        }
      },
    );
    resetSharedAudioBusForTests();
    assert.equal(world.sfx(), null);
    assert.equal(world.playClick(), false);
    assert.doesNotThrow(world.unlockAudio);
  } finally {
    Reflect.set(globalThis, "AudioContext", prev);
    resetSharedAudioBusForTests();
  }
});

test("ambience falls back to a no-op when node creation fails", () => {
  withRunningAudio(() => {
    const ctx = world.sfx()?.ctx;
    assert.ok(ctx);
    const original = ctx.createBufferSource;
    ctx.createBufferSource = () => {
      throw new Error("boom");
    };
    const stop = world.startAmbience("city");
    assert.doesNotThrow(stop);
    ctx.createBufferSource = original;
  });
});

test("ambience stop tolerates sources that throw on stop", () => {
  withRunningAudio(() => {
    const ctx = world.sfx()?.ctx;
    assert.ok(ctx);
    const original = ctx.createOscillator.bind(ctx);
    ctx.createOscillator = () => {
      const osc = original();
      osc.stop = () => {
        throw new Error("already stopped");
      };
      return osc;
    };
    const stop = world.startAmbience("city");
    assert.doesNotThrow(stop);
  });
});
