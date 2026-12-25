// The Bassline mixer with a running fake context and mocked timers: the 16-step
// groove, mutes, crossfader volumes, BPM-driven restarts and disposal.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { makeRecordingContext, newRec } from "../../audio/recordingContext.ts";
import { DJMixerEngine } from "./mixer.ts";

/** A manual clock standing in for setInterval/clearInterval (node's mock
 * timers hand back objects that Number() turns into NaN). */
function fakeTimers() {
  const realSet = globalThis.setInterval;
  const realClear = globalThis.clearInterval;
  const live = new Map<number, { fn: () => void; ms: number }>();
  let next = 1;
  Reflect.set(globalThis, "setInterval", (fn: () => void, ms: number) => {
    live.set(next, { fn, ms });
    return next++;
  });
  Reflect.set(globalThis, "clearInterval", (id: number) => live.delete(id));
  return {
    /** Runs every live interval as often as it fits in `ms`. */
    tick(ms: number) {
      for (const { fn, ms: every } of [...live.values()])
        for (let t = every; t <= ms + 1e-9; t += every) fn();
    },
    restore() {
      Reflect.set(globalThis, "setInterval", realSet);
      Reflect.set(globalThis, "clearInterval", realClear);
    },
  };
}

function setup() {
  const rec = newRec();
  const ctx = makeRecordingContext(rec);
  const oscs = () => rec.created.filter((k) => k === "osc").length;
  return { rec, ctx, mixer: new DJMixerEngine(ctx), oscs };
}

describe("Bassline mixer groove", () => {
  it("start plays step 0 at once: kick, bass and arp, no hat", () => {
    const { mixer, oscs } = setup();
    try {
      mixer.start();
      assert.equal(mixer.getState().isPlaying, true);
      assert.equal(oscs(), 3);
    } finally {
      mixer.stop();
    }
  });

  it("start while playing does nothing", () => {
    const { mixer, oscs } = setup();
    try {
      mixer.start();
      const n = oscs();
      mixer.start();
      assert.equal(oscs(), n);
    } finally {
      mixer.stop();
    }
  });

  it("ticks every 16th note and loops after 16 steps", () => {
    const timers = fakeTimers();
    try {
      const { mixer, oscs } = setup();
      mixer.start();
      const interval = (60 / 128 / 4) * 1000;
      const after0 = oscs();
      timers.tick(interval);
      // step 1: hi-hat (odd step) and arp, no kick, no bass
      assert.equal(oscs() - after0, 2);
      timers.tick(interval * 15);
      assert.ok(oscs() > after0 + 2);
      mixer.stop();
      const stopped = oscs();
      timers.tick(interval * 4);
      assert.equal(oscs(), stopped, "no ticks after stop");
    } finally {
      timers.restore();
    }
  });

  it("mutes silence their tracks", () => {
    const { mixer, oscs } = setup();
    mixer.toggleMute("bass");
    mixer.toggleMute("drums");
    mixer.toggleMute("lead");
    try {
      mixer.start();
      assert.equal(oscs(), 0);
    } finally {
      mixer.stop();
    }
  });

  it("a BPM change while playing restarts the timer at the new tempo", () => {
    const timers = fakeTimers();
    try {
      const { mixer, oscs } = setup();
      mixer.start();
      mixer.setBpm(160);
      const before = oscs();
      timers.tick((60 / 160 / 4) * 1000);
      assert.ok(oscs() > before);
      mixer.stop();
    } finally {
      timers.restore();
    }
  });

  it("filter cutoff reaches the live filter node", () => {
    const { mixer, rec } = setup();
    mixer.setFilterCutoff(900);
    assert.equal(mixer.getState().filterCutoff, 900);
    const filter = rec.nodes[rec.created.indexOf("filter")];
    assert.equal(filter.frequency.target, 900);
  });

  it("airhorn plays a three-note brass chord", () => {
    const { mixer, oscs } = setup();
    mixer.triggerAirhorn();
    assert.equal(oscs(), 3);
  });

  it("dispose stops the groove and tolerates a failing disconnect", () => {
    const { mixer } = setup();
    mixer.start();
    mixer.dispose();
    assert.equal(mixer.getState().isPlaying, false);
    assert.doesNotThrow(() => mixer.dispose());
  });

  it("a suspended context is resumed on start", () => {
    const rec = newRec();
    const ctx = makeRecordingContext(rec);
    let resumed = 0;
    Object.defineProperty(ctx, "state", { value: "suspended" });
    ctx.resume = () => {
      resumed++;
      return Promise.reject(new Error("blocked"));
    };
    const mixer = new DJMixerEngine();
    // adopt the context through the lazy path used in the browser
    Reflect.set(mixer, "ctx", ctx);
    mixer.start();
    assert.equal(resumed, 1);
    mixer.stop();
  });
});

describe("Bassline mixer cleanup", () => {
  it("every voice disconnects itself once it ends", () => {
    const { mixer, rec } = setup();
    mixer.start();
    mixer.triggerAirhorn();
    const ending = rec.nodes.filter((n) => n.onended);
    assert.ok(ending.length >= 6);
    assert.doesNotThrow(() => ending.forEach((n) => n.onended?.()));
    mixer.dispose();
  });
});
