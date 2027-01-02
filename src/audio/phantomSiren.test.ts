// Tests for the phantom distant police siren parameter mapper.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resetSharedAudioBusForTests } from "./audioBus.ts";
import {
  phantomSirenParams,
  setPhantomSirenLevel,
  stopPhantomSiren,
} from "./phantomSiren.ts";

test("phantomSirenParams is silent when sober or invalid", () => {
  assert.deepEqual(phantomSirenParams(0, 1.2), {
    gain: 0,
    freqHz: 600,
    cutoffHz: 450,
  });
  assert.deepEqual(phantomSirenParams(Number.NaN, 1), {
    gain: 0,
    freqHz: 600,
    cutoffHz: 450,
  });
  assert.deepEqual(phantomSirenParams(-0.5, 1), {
    gain: 0,
    freqHz: 600,
    cutoffHz: 450,
  });
});

test("phantomSirenParams produces a soft muffled Doppler sweep when active", () => {
  const a = phantomSirenParams(1, 0);
  const b = phantomSirenParams(1, 1.2);
  assert.ok(a.gain > 0 && a.gain <= 0.08);
  assert.ok(a.freqHz >= 450 && a.freqHz <= 900);
  assert.ok(b.freqHz >= 450 && b.freqHz <= 900);
  assert.notEqual(a.freqHz, b.freqHz);
  assert.ok(a.cutoffHz > 400 && a.cutoffHz < 1200);
});

class FakeNode {
  disconnected = false;
  connect(target: unknown): unknown {
    return target;
  }
  disconnect(): void {
    this.disconnected = true;
  }
}

class FakeParam {
  value = 0;
  calls: number[][] = [];
  setTargetAtTime(...args: number[]): void {
    this.calls.push(args);
  }
}

class FakeGain extends FakeNode {
  gain = new FakeParam();
}

class FakeFilter extends FakeNode {
  type = "";
  frequency = new FakeParam();
}

class FakeOsc extends FakeNode {
  type = "";
  frequency = new FakeParam();
  started = false;
  stopped = false;
  throwOnStop = false;
  start(): void {
    this.started = true;
  }
  stop(): void {
    this.stopped = true;
    if (this.throwOnStop) throw new Error("already stopped");
  }
}

function installFakeAudio(
  t: { after: (fn: () => void) => void },
  throwOnOsc = false,
) {
  const oscs: FakeOsc[] = [];
  const gains: FakeGain[] = [];
  const filters: FakeFilter[] = [];
  let state = "running";
  class FakeAudioContext {
    currentTime = 2;
    destination = new FakeNode();
    get state() {
      return state;
    }
    createGain() {
      const g = new FakeGain();
      gains.push(g);
      return g;
    }
    createBiquadFilter() {
      const f = new FakeFilter();
      filters.push(f);
      return f;
    }
    createOscillator() {
      if (throwOnOsc) throw new Error("osc boom");
      const o = new FakeOsc();
      oscs.push(o);
      return o;
    }
  }
  const prev = Reflect.get(globalThis, "AudioContext");
  Reflect.set(globalThis, "AudioContext", FakeAudioContext);
  resetSharedAudioBusForTests();
  stopPhantomSiren();
  t.after(() => {
    stopPhantomSiren();
    resetSharedAudioBusForTests();
    if (prev === undefined) Reflect.deleteProperty(globalThis, "AudioContext");
    else Reflect.set(globalThis, "AudioContext", prev);
  });
  return {
    oscs,
    gains,
    filters,
    setState: (next: string) => {
      state = next;
    },
  };
}

test("setPhantomSirenLevel creates, updates, eases down, and stops siren nodes", (t) => {
  const { oscs, gains, filters, setState } = installFakeAudio(t);
  // noop when already silent
  setPhantomSirenLevel(0, 0);
  assert.equal(oscs.length, 0);

  // suspended context does not create nodes
  setState("suspended");
  setPhantomSirenLevel(0.6, 1);
  assert.equal(oscs.length, 0);

  // running creates oscillator, lowpass filter, and gain node
  setState("running");
  setPhantomSirenLevel(0.8, 1.5);
  assert.equal(oscs.length, 1);
  assert.equal(oscs[0].started, true);
  assert.equal(oscs[0].type, "triangle");
  const sirenFilter = filters.at(-1);
  assert.ok(sirenFilter);
  assert.equal(sirenFilter.type, "lowpass");
  assert.ok(oscs[0].frequency.calls.length === 1);
  assert.ok(sirenFilter.frequency.calls.length === 1);
  const sirenGain = gains.at(-1);
  assert.ok(sirenGain && sirenGain.gain.calls.length === 1);

  // updating reuses nodes
  setPhantomSirenLevel(0.5, 2.0);
  assert.equal(oscs.length, 1);
  assert.equal(sirenGain.gain.calls.length, 2);

  // easing to 0 targets gain 0 without throwing
  setPhantomSirenLevel(0, 2.5);
  assert.deepEqual(sirenGain.gain.calls.at(-1), [0, 2, 0.35]);

  // normal stop disconnects all three nodes
  stopPhantomSiren();
  assert.equal(oscs[0].stopped, true);
  assert.equal(sirenFilter.disconnected, true);
  assert.equal(sirenGain.disconnected, true);

  // stop handles already-stopped error cleanly
  setPhantomSirenLevel(0.4, 3);
  oscs[1].throwOnStop = true;
  assert.doesNotThrow(() => stopPhantomSiren());
});

test("setPhantomSirenLevel ignores audio construction errors", (t) => {
  installFakeAudio(t, true);
  assert.doesNotThrow(() => setPhantomSirenLevel(1, 0.5));
});
