// Unit tests for procedural volleyball contact sounds (volleyballAudio.ts).
// Verifies distinct synthesis parameters for serve, hit, net, sand, and miss,
// shared SFX bus routing (mute/volume), level clamping, and graceful fallbacks.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { toAudioContext } from "./fakeAudioContext.ts";
import { playVolleyContact, type VolleyContact } from "./volleyballAudio.ts";

type ParamRecord = {
  set: { value: number; time: number }[];
  ramp: { value: number; time: number }[];
  setValueAtTime(value: number, time: number): void;
  exponentialRampToValueAtTime(value: number, time: number): void;
};

type FakeNode = {
  connect(next: FakeNode): FakeNode;
  connectedTo: FakeNode[];
};

type FakeOsc = FakeNode & {
  type: OscillatorType;
  frequency: ParamRecord;
  startedAt: number | null;
  stoppedAt: number | null;
  start(at: number): void;
  stop(at: number): void;
};

type FakeGain = FakeNode & { gain: ParamRecord };

type FakeFilter = FakeNode & {
  type: BiquadFilterType;
  frequency: ParamRecord;
  Q: ParamRecord;
};

type FakeBufferSrc = FakeNode & {
  buffer: object | null;
  startedAt: number | null;
  stoppedAt: number | null;
  start(at: number): void;
  stop(at: number): void;
};

function makeParam(): ParamRecord {
  const set: { value: number; time: number }[] = [];
  const ramp: { value: number; time: number }[] = [];
  return {
    set,
    ramp,
    setValueAtTime(value: number, time: number) {
      set.push({ value, time });
    },
    exponentialRampToValueAtTime(value: number, time: number) {
      ramp.push({ value, time });
    },
  };
}

function makeFakeNode(): FakeNode {
  const node: FakeNode = {
    connectedTo: [],
    connect(next: FakeNode) {
      node.connectedTo.push(next);
      return next;
    },
  };
  return node;
}

function toAudioNode(fake: FakeNode): AudioNode {
  const ctx = toAudioContext({
    currentTime: 0,
    createGain: () => fake,
  });
  return ctx.createGain();
}

function createFakeAudio(state: AudioContextState = "running") {
  const oscs: FakeOsc[] = [];
  const gains: FakeGain[] = [];
  const filters: FakeFilter[] = [];
  const sources: FakeBufferSrc[] = [];
  let buffersCreated = 0;
  const dest = makeFakeNode();

  const raw = {
    state,
    currentTime: 2.5,
    sampleRate: 8000,
    createBuffer(channels: number, length: number, sampleRate: number) {
      buffersCreated += 1;
      const data = new Float32Array(length);
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData: () => data,
      };
    },
    createOscillator() {
      const node: FakeOsc = {
        ...makeFakeNode(),
        type: "sine",
        frequency: makeParam(),
        startedAt: null,
        stoppedAt: null,
        start(at: number) {
          node.startedAt = at;
        },
        stop(at: number) {
          node.stoppedAt = at;
        },
      };
      oscs.push(node);
      return node;
    },
    createGain() {
      const node: FakeGain = { ...makeFakeNode(), gain: makeParam() };
      gains.push(node);
      return node;
    },
    createBiquadFilter() {
      const node: FakeFilter = {
        ...makeFakeNode(),
        type: "lowpass",
        frequency: makeParam(),
        Q: makeParam(),
      };
      filters.push(node);
      return node;
    },
    createBufferSource() {
      const node: FakeBufferSrc = {
        ...makeFakeNode(),
        buffer: null,
        startedAt: null,
        stoppedAt: null,
        start(at: number) {
          node.startedAt = at;
        },
        stop(at: number) {
          node.stoppedAt = at;
        },
      };
      sources.push(node);
      return node;
    },
  };

  return {
    ctx: toAudioContext(raw),
    dest: toAudioNode(dest),
    destNode: dest,
    oscs,
    gains,
    filters,
    sources,
    get buffersCreated() {
      return buffersCreated;
    },
  };
}

describe("playVolleyContact", () => {
  it("synthesizes distinct sound graphs for every contact type", () => {
    const contacts: VolleyContact[] = ["serve", "hit", "net", "sand", "miss"];
    const signatures = new Set<string>();

    for (const kind of contacts) {
      const fake = createFakeAudio();
      const ok = playVolleyContact(kind, 1, {
        getContext: () => fake.ctx,
        getDestination: () => fake.dest,
      });
      assert.equal(ok, true, `${kind} should schedule audio`);
      assert.ok(fake.oscs.length > 0, `${kind} should play at least one tone`);
      assert.ok(
        fake.sources.length > 0,
        `${kind} should play at least one noise burst`,
      );
      for (const osc of fake.oscs) {
        assert.notEqual(osc.startedAt, null);
        assert.ok(
          osc.startedAt !== null &&
            osc.stoppedAt !== null &&
            osc.stoppedAt > osc.startedAt,
        );
      }
      for (const src of fake.sources) {
        assert.notEqual(src.buffer, null);
        assert.notEqual(src.startedAt, null);
        assert.ok(
          src.startedAt !== null &&
            src.stoppedAt !== null &&
            src.stoppedAt > src.startedAt,
        );
      }
      // Every gain envelope must connect to the SFX destination.
      for (const gain of fake.gains) {
        assert.ok(gain.connectedTo.includes(fake.destNode));
      }

      const sig = JSON.stringify({
        oscs: fake.oscs.map((o) => [o.type, o.frequency.set[0]?.value]),
        filters: fake.filters.map((f) => [f.type, f.frequency.set[0]?.value]),
      });
      signatures.add(sig);
    }

    assert.equal(signatures.size, contacts.length);
  });

  it("reuses the cached white-noise buffer on the same AudioContext", () => {
    const fake = createFakeAudio();
    const deps = {
      getContext: () => fake.ctx,
      getDestination: () => fake.dest,
    };
    assert.equal(playVolleyContact("serve", 0.9, deps), true);
    assert.equal(playVolleyContact("sand", 0.7, deps), true);
    assert.equal(fake.buffersCreated, 1);
  });

  it("clamps levels safely across edge and non-finite inputs", () => {
    const low = createFakeAudio();
    playVolleyContact("hit", -5, {
      getContext: () => low.ctx,
      getDestination: () => low.dest,
    });
    assert.ok(Math.abs(low.gains[0].gain.set[0].value - 0.03) < 1e-6);

    const high = createFakeAudio();
    playVolleyContact("hit", 4, {
      getContext: () => high.ctx,
      getDestination: () => high.dest,
    });
    assert.ok(Math.abs(high.gains[0].gain.set[0].value - 0.3) < 1e-6);

    const nan = createFakeAudio();
    playVolleyContact("hit", Number.NaN, {
      getContext: () => nan.ctx,
      getDestination: () => nan.dest,
    });
    assert.ok(Math.abs(nan.gains[0].gain.set[0].value - 0.3) < 1e-6);
  });

  it("returns false when context is missing, suspended, destination missing, or throws", () => {
    assert.equal(
      playVolleyContact("serve", 1, {
        getContext: () => null,
        getDestination: () => null,
      }),
      false,
    );

    const suspended = createFakeAudio("suspended");
    assert.equal(
      playVolleyContact("hit", 1, {
        getContext: () => suspended.ctx,
        getDestination: () => suspended.dest,
      }),
      false,
    );

    const running = createFakeAudio("running");
    assert.equal(
      playVolleyContact("net", 1, {
        getContext: () => running.ctx,
        getDestination: () => null,
      }),
      false,
    );

    assert.equal(
      playVolleyContact("miss", 1, {
        getContext: () => {
          throw new Error("boom");
        },
        getDestination: () => running.dest,
      }),
      false,
    );
  });

  it("uses the shared audio bus by default and returns false when unavailable in Node", () => {
    assert.equal(playVolleyContact("serve", 0.8), false);
  });
});
