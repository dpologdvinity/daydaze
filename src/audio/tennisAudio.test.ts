// Unit tests for procedural Courtside Club tennis contact audio: serve,
// court bounces, successful return, pro return, winner, net contact, missed
// return, point reset, cue buffer reuse, and shared SFX bus routing.
import assert from "node:assert/strict";
import test from "node:test";
import { getSharedAudioBus, resetSharedAudioBusForTests } from "./audioBus.ts";
import { toAudioContext } from "./fakeAudioContext.ts";
import {
  BOUNCE_FRACTION,
  OUTGOING_SECONDS,
  newTennisAudioState,
  playTennisCue,
  resetTennisAudio,
  stepTennisAudio,
  type TennisAudioSnapshot,
  type TennisAudioState,
  type TennisCueKind,
} from "./tennisAudio.ts";

function cueList(state: TennisAudioState) {
  return state.cues
    .slice(0, state.cueCount)
    .map((c) => ({ kind: c.kind, gain: c.gain }));
}

function snap(
  overrides: Partial<TennisAudioSnapshot> & {
    phase: TennisAudioSnapshot["phase"];
  },
): TennisAudioSnapshot {
  return {
    since: 1000,
    arrives: 2500,
    now: 1000,
    rally: 0,
    lastSwing: null,
    lastOutcome: null,
    ...overrides,
  };
}

function installFakeAudio() {
  const previous: unknown = Reflect.get(globalThis, "AudioContext");
  const connections: unknown[] = [];
  let oscCreated = 0;
  let noiseCreated = 0;
  let buffersCreated = 0;
  let starts = 0;
  let stops = 0;

  const param = () => ({
    value: 0,
    setValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: () => {},
  });

  const makeNode = (kind: string) => ({
    type: "",
    buffer: null,
    Q: param(),
    gain: param(),
    frequency: param(),
    connect(target: unknown) {
      if (kind === "gain") connections.push(target);
      return target;
    },
    disconnect: () => {},
    start: () => {
      starts += 1;
    },
    stop: () => {
      stops += 1;
    },
  });

  const fake = {
    currentTime: 5,
    state: "running",
    sampleRate: 48000,
    destination: { id: "speakers" },
    createGain: () => makeNode("gain"),
    createOscillator: () => {
      oscCreated += 1;
      return makeNode("osc");
    },
    createBiquadFilter: () => makeNode("filter"),
    createBufferSource: () => {
      noiseCreated += 1;
      return makeNode("noise");
    },
    createBuffer: (_c: number, length: number) => {
      buffersCreated += 1;
      return {
        getChannelData: () => new Float32Array(length),
      };
    },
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
    connections,
    stats: () => ({ oscCreated, noiseCreated, buffersCreated, starts, stops }),
    resetCounts() {
      oscCreated = 0;
      noiseCreated = 0;
      starts = 0;
      stops = 0;
      connections.length = 0;
    },
    restore() {
      resetSharedAudioBusForTests();
      Reflect.set(globalThis, "AudioContext", previous);
    },
  };
}

test("serve, incoming bounce, successful return, outgoing bounce, and pro return", () => {
  const state = newTennisAudioState();
  const slot0 = state.cues[0];
  const slot1 = state.cues[1];

  // Match starts: pro serves the ball.
  stepTennisAudio(
    state,
    snap({ phase: "incoming", since: 0, arrives: 1500, now: 0, rally: 0 }),
  );
  assert.deepEqual(cueList(state), [{ kind: "serve", gain: 1 }]);
  assert.equal(state.cues[0], slot0);

  // Mid-flight before bounce: silent.
  stepTennisAudio(
    state,
    snap({ phase: "incoming", since: 0, arrives: 1500, now: 900, rally: 0 }),
  );
  assert.equal(state.cueCount, 0);

  // Ball hits the clay court at BOUNCE_FRACTION: single bounce cue.
  stepTennisAudio(
    state,
    snap({
      phase: "incoming",
      since: 0,
      arrives: 1500,
      now: 1500 * BOUNCE_FRACTION,
      rally: 0,
    }),
  );
  assert.deepEqual(cueList(state), [{ kind: "bounce", gain: 1 }]);

  // Subsequent frame past bounce does not double-play.
  stepTennisAudio(
    state,
    snap({ phase: "incoming", since: 0, arrives: 1500, now: 1400, rally: 0 }),
  );
  assert.equal(state.cueCount, 0);

  // Player hits a good return.
  stepTennisAudio(
    state,
    snap({
      phase: "outgoing",
      since: 1450,
      arrives: 1500,
      now: 1450,
      rally: 1,
      lastSwing: "good",
      lastOutcome: "rally",
    }),
  );
  assert.deepEqual(cueList(state), [{ kind: "return", gain: 0.9 }]);
  assert.equal(state.cues[0], slot0);

  // Outgoing ball bounces on the pro's side slightly quieter.
  stepTennisAudio(
    state,
    snap({
      phase: "outgoing",
      since: 1450,
      arrives: 1500,
      now: 1450 + OUTGOING_SECONDS * 1000 * BOUNCE_FRACTION,
      rally: 1,
      lastSwing: "good",
      lastOutcome: "rally",
    }),
  );
  assert.deepEqual(cueList(state), [{ kind: "bounce", gain: 0.72 }]);
  assert.equal(state.cues[1], slot1);

  // Pro returns the rally shot.
  stepTennisAudio(
    state,
    snap({
      phase: "incoming",
      since: 2350,
      arrives: 3750,
      now: 2350,
      rally: 1,
      lastSwing: "good",
      lastOutcome: "rally",
    }),
  );
  assert.deepEqual(cueList(state), [{ kind: "return", gain: 0.85 }]);

  // Player hits a perfect return.
  stepTennisAudio(
    state,
    snap({
      phase: "outgoing",
      since: 3740,
      arrives: 3750,
      now: 3740,
      rally: 2,
      lastSwing: "perfect",
      lastOutcome: "rally",
    }),
  );
  assert.deepEqual(cueList(state), [{ kind: "return", gain: 1 }]);
});

test("net contact on early swing, miss on late swing, winner return, and point reset", () => {
  const state = newTennisAudioState();

  // Serve starts.
  stepTennisAudio(
    state,
    snap({ phase: "incoming", since: 0, arrives: 1500, now: 0 }),
  );
  assert.deepEqual(cueList(state), [{ kind: "serve", gain: 1 }]);

  // Too early -> net cord contact.
  stepTennisAudio(
    state,
    snap({
      phase: "between",
      since: 700,
      arrives: 1500,
      now: 700,
      rally: 0,
      lastSwing: "early",
      lastOutcome: "lost",
    }),
  );
  assert.deepEqual(cueList(state), [{ kind: "net", gain: 0.9 }]);

  // New point fed after pause: reset + serve (and late frame triggers bounce slot growth).
  stepTennisAudio(
    state,
    snap({
      phase: "incoming",
      since: 2300,
      arrives: 3800,
      now: 3600,
      rally: 0,
      lastSwing: "early",
      lastOutcome: "lost",
    }),
  );
  assert.deepEqual(cueList(state), [
    { kind: "reset", gain: 0.55 },
    { kind: "serve", gain: 1 },
    { kind: "bounce", gain: 1 },
  ]);

  // Missed return (too late).
  stepTennisAudio(
    state,
    snap({
      phase: "between",
      since: 4200,
      arrives: 3800,
      now: 4200,
      rally: 0,
      lastSwing: "late",
      lastOutcome: "lost",
    }),
  );
  assert.deepEqual(cueList(state), [{ kind: "miss", gain: 0.85 }]);

  // Next point starts, then player hits a winner.
  stepTennisAudio(
    state,
    snap({
      phase: "incoming",
      since: 5800,
      arrives: 7200,
      now: 5800,
      rally: 0,
    }),
  );
  assert.deepEqual(cueList(state), [
    { kind: "reset", gain: 0.55 },
    { kind: "serve", gain: 1 },
  ]);
  stepTennisAudio(
    state,
    snap({
      phase: "between",
      since: 7200,
      arrives: 7200,
      now: 7200,
      rally: 0,
      lastSwing: "perfect",
      lastOutcome: "winner",
    }),
  );
  assert.deepEqual(cueList(state), [{ kind: "return", gain: 1 }]);

  // Match ends: point reset cue.
  stepTennisAudio(
    state,
    snap({
      phase: "over",
      since: 8800,
      arrives: 7200,
      now: 8800,
      rally: 0,
      lastSwing: "perfect",
      lastOutcome: "winner",
    }),
  );
  assert.deepEqual(cueList(state), [{ kind: "reset", gain: 0.7 }]);

  // Play again from over state emits reset + serve.
  stepTennisAudio(
    state,
    snap({
      phase: "incoming",
      since: 9500,
      arrives: 11000,
      now: 9500,
      rally: 0,
    }),
  );
  assert.deepEqual(cueList(state), [
    { kind: "reset", gain: 0.55 },
    { kind: "serve", gain: 1 },
  ]);

  // Leaving court clears latches and emits nothing.
  stepTennisAudio(state, snap({ phase: "off" }));
  assert.equal(state.cueCount, 0);
  assert.equal(state.prevPhase, "off");

  resetTennisAudio(state);
  assert.equal(state.lastSince, -1);
});

test("zero or negative flight duration skips bounce cleanly", () => {
  const state = newTennisAudioState();
  stepTennisAudio(
    state,
    snap({ phase: "incoming", since: 1000, arrives: 1000, now: 1000 }),
  );
  assert.deepEqual(cueList(state), [{ kind: "serve", gain: 1 }]);
  stepTennisAudio(
    state,
    snap({ phase: "incoming", since: 1000, arrives: 1000, now: 1500 }),
  );
  assert.equal(state.cueCount, 0);
});

test("playTennisCue synthesizes every cue through the shared SFX bus and caches noise buffer", () => {
  const audio = installFakeAudio();
  try {
    const bus = getSharedAudioBus();
    const sfxDest = bus.getSfxDestination();
    assert.ok(sfxDest);

    const kinds: TennisCueKind[] = [
      "serve",
      "return",
      "bounce",
      "net",
      "miss",
      "reset",
    ];
    for (const kind of kinds) {
      audio.resetCounts();
      playTennisCue(kind, 0.8);
      const stats = audio.stats();
      assert.ok(stats.oscCreated >= 1, `${kind} should create oscillator`);
      assert.ok(stats.starts >= 1, `${kind} should start audio nodes`);
      assert.equal(stats.starts, stats.stops, `${kind} should schedule stop`);
      assert.ok(
        audio.connections.includes(sfxDest),
        `${kind} must route through shared SFX destination`,
      );
    }

    // One shared noise buffer created across all cues on the same AudioContext.
    assert.equal(audio.stats().buffersCreated, 1);

    // Master mute, SFX mute, and volume reach the shared bus cleanly.
    bus.setMasterVolume(0.4);
    assert.equal(bus.getMasterVolume(), 0.4);
    bus.setSfxMuted(true);
    assert.equal(bus.getSfxGainValue(), 0);
    bus.setSfxMuted(false);
    assert.equal(bus.getSfxGainValue(), 1);

    // Non-positive or non-finite gain scale is a no-op.
    audio.resetCounts();
    playTennisCue("serve", 0);
    playTennisCue("bounce", Number.NaN);
    assert.equal(audio.stats().starts, 0);

    // Suspended AudioContext skips playback cleanly.
    audio.fake.state = "suspended";
    audio.resetCounts();
    playTennisCue("return", 1);
    assert.equal(audio.stats().starts, 0);
  } finally {
    audio.restore();
  }
});
