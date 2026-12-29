// Unit tests for Surf Shack ride audio: phase transitions, hiss mix rules,
// complete run, wipeout, cancelled session, unmount cleanup, and shared SFX
// bus routing.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SURF_DISMOUNT_GAIN,
  SURF_SOUND_IDS,
  SURF_TAKEOFF_GAIN,
  SURF_WIPEOUT_GAIN,
  SurfHissLoop,
  createSurfAudioController,
  newSurfAudioState,
  resetSurfAudio,
  stepSurfAudio,
  surfPhaseOf,
  writeSurfHissMix,
  type SurfHissPlayer,
} from "./surfAudio.ts";
import { getSharedAudioBus, resetSharedAudioBusForTests } from "./audioBus.ts";
import { toAudioContext } from "./fakeAudioContext.ts";
import type { SoundPlayback } from "./soundFiles.ts";
import type { OneShotId } from "./soundIds.ts";

function makeHarness() {
  const played: { id: OneShotId; gain: number; stops: number }[] = [];
  const hissUpdates: { level: number; freq: number }[] = [];
  let hissStops = 0;
  const preloaded: (readonly OneShotId[])[] = [];

  const hiss: SurfHissPlayer = {
    update(level, freq) {
      hissUpdates.push({ level, freq });
    },
    stop() {
      hissStops += 1;
    },
  };

  const controller = createSurfAudioController({
    hiss,
    preload: (ids) => preloaded.push(ids),
    play: (id, gainOrFn) => {
      const gain = typeof gainOrFn === "function" ? gainOrFn() : gainOrFn;
      const entry = { id, gain, stops: 0 };
      played.push(entry);
      const playback: SoundPlayback = {
        setGain: () => undefined,
        stop: () => {
          entry.stops += 1;
        },
      };
      return Promise.resolve(playback);
    },
  });

  return {
    controller,
    played,
    hissUpdates,
    get hissStops() {
      return hissStops;
    },
    preloaded,
  };
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

describe("surfAudio pure state", () => {
  it("maps session flags to surf phases", () => {
    assert.equal(surfPhaseOf(false, "riding"), "idle");
    assert.equal(surfPhaseOf(false, "wiped"), "idle");
    assert.equal(surfPhaseOf(true, "riding"), "riding");
    assert.equal(surfPhaseOf(true, "wiped"), "wiped");
    assert.equal(surfPhaseOf(true, "done"), "done");
  });

  it("scales hiss louder and brighter with speed and pocket grip", () => {
    const slowOut = writeSurfHissMix(0, false, { level: 0, freq: 0 });
    const fastOut = writeSurfHissMix(4, false, { level: 0, freq: 0 });
    const slowIn = writeSurfHissMix(0, true, { level: 0, freq: 0 });
    const fastIn = writeSurfHissMix(4, true, { level: 0, freq: 0 });

    assert.ok(slowIn.level > slowOut.level);
    assert.ok(fastIn.level > slowIn.level);
    assert.ok(fastOut.level > slowOut.level);
    assert.ok(fastIn.freq > slowIn.freq);
    assert.ok(fastIn.freq > fastOut.freq);

    const nanMix = writeSurfHissMix(Number.NaN, true, { level: 0, freq: 0 });
    assert.equal(nanMix.level, slowIn.level);
    assert.equal(nanMix.freq, slowIn.freq);
  });

  it("reuses hiss and cue slot objects across frames", () => {
    const state = newSurfAudioState();
    const hissRef = state.hiss;
    const slotRef = state.cueSlot;

    const takeoff = stepSurfAudio(state, true, "riding", 1.5, true);
    assert.equal(takeoff.hiss, hissRef);
    assert.equal(takeoff.cue, slotRef);
    assert.equal(takeoff.cue?.kind, "takeoff");

    const cruise = stepSurfAudio(state, true, "riding", 3.0, false);
    assert.equal(cruise.hiss, hissRef);
    assert.equal(cruise.cue, null);

    const dismount = stepSurfAudio(state, true, "done", 0, false);
    assert.equal(dismount.hiss, hissRef);
    assert.equal(dismount.cue, slotRef);
    assert.equal(dismount.cue?.kind, "dismount");

    resetSurfAudio(state);
    assert.equal(state.phase, "idle");
    assert.equal(state.hiss.level, 0);
    assert.equal(state.cue, null);
  });
});

describe("createSurfAudioController", () => {
  it("plays takeoff splash, modulates hiss, and plays dismount on a complete run", async () => {
    const h = makeHarness();
    h.controller.preload();
    assert.deepEqual(h.preloaded, [SURF_SOUND_IDS]);

    // Idle frame stays silent.
    h.controller.update(false, "riding", 0, false);
    assert.equal(h.played.length, 0);
    assert.equal(h.hissUpdates.at(-1)?.level, 0);

    // Paddle out -> takeoff splash and hiss begins.
    h.controller.update(true, "riding", 0.5, true);
    await flush();
    assert.equal(h.played.length, 1);
    assert.equal(h.played[0]?.id, "waterpark-splash");
    assert.equal(h.played[0]?.gain, SURF_TAKEOFF_GAIN);
    const takeoffHiss = h.hissUpdates.at(-1)?.level ?? 0;
    assert.ok(takeoffHiss > 0);

    // Carving faster in the pocket raises hiss level and frequency.
    h.controller.update(true, "riding", 3.5, true);
    const carveHiss = h.hissUpdates.at(-1)?.level ?? 0;
    assert.ok(carveHiss > takeoffHiss);
    assert.equal(h.played.length, 1);

    // Riding the wave in -> stops hiss and plays softer dismount splash.
    h.controller.update(true, "done", 0, false);
    await flush();
    assert.equal(h.hissUpdates.at(-1)?.level, 0);
    assert.equal(h.played.length, 2);
    assert.equal(h.played[1]?.id, "waterpark-splash");
    assert.equal(h.played[1]?.gain, SURF_DISMOUNT_GAIN);
  });

  it("plays heavy wipeout splash and stops hiss when wiping out, then restarts cleanly", async () => {
    const h = makeHarness();

    h.controller.update(true, "riding", 2.0, false);
    await flush();
    assert.equal(h.played.length, 1);

    h.controller.update(true, "wiped", 2.0, false);
    await flush();
    assert.equal(h.hissUpdates.at(-1)?.level, 0);
    assert.equal(h.played.length, 2);
    assert.equal(h.played[1]?.id, "splash");
    assert.equal(h.played[1]?.gain, SURF_WIPEOUT_GAIN);
    assert.equal(h.played[0]?.stops, 1);

    // Paddle out again from wiped state triggers a fresh takeoff splash.
    h.controller.update(true, "riding", 0, true);
    await flush();
    assert.equal(h.played.length, 3);
    assert.equal(h.played[2]?.id, "waterpark-splash");
    assert.equal(h.played[2]?.gain, SURF_TAKEOFF_GAIN);
  });

  it("silences hiss and cancels active splash with no wipeout cue when cancelled mid-ride", async () => {
    const h = makeHarness();

    h.controller.update(true, "riding", 2.5, true);
    await flush();
    assert.equal(h.played.length, 1);
    assert.equal(h.played[0]?.stops, 0);

    // Player clicks "Back to the sand" / presses Escape.
    h.controller.update(false, "riding", 0, false);
    assert.equal(h.hissUpdates.at(-1)?.level, 0);
    assert.equal(h.played.length, 1);
    assert.equal(h.played[0]?.stops, 1);
  });

  it("cancels active splash when transitioning to idle from wiped or done", async () => {
    const h = makeHarness();

    h.controller.update(true, "riding", 2.0, false);
    await flush();
    h.controller.update(true, "wiped", 2.0, false);
    await flush();
    assert.equal(h.played.length, 2);
    assert.equal(h.played[1]?.stops, 0);

    h.controller.update(false, "wiped", 0, false);
    assert.equal(h.played[1]?.stops, 1);

    h.controller.update(true, "riding", 2.0, false);
    await flush();
    h.controller.update(true, "done", 0, false);
    await flush();
    assert.equal(h.played.length, 4);
    assert.equal(h.played[3]?.stops, 0);

    h.controller.update(false, "done", 0, false);
    assert.equal(h.played[3]?.stops, 1);
  });

  it("stops hiss and cancels in-flight async splash on dispose/unmount", async () => {
    let resolvePending: ((p: SoundPlayback) => void) | undefined;
    let pendingStops = 0;
    let lateGain = -1;
    let hissStops = 0;

    const controller = createSurfAudioController({
      hiss: {
        update: () => undefined,
        stop: () => {
          hissStops += 1;
        },
      },
      play: (_id, gainOrFn) =>
        new Promise<SoundPlayback>((resolve) => {
          resolvePending = (p) => {
            lateGain = typeof gainOrFn === "function" ? gainOrFn() : gainOrFn;
            resolve(p);
          };
        }),
    });

    controller.update(true, "riding", 1.2, true);
    controller.dispose();
    assert.equal(hissStops, 1);
    assert.equal(controller.getState().phase, "idle");
    assert.equal(controller.getState().hiss.level, 0);

    resolvePending?.({
      setGain: () => undefined,
      stop: () => {
        pendingStops += 1;
      },
    });
    await flush();

    assert.equal(lateGain, 0);
    assert.equal(pendingStops, 1);
  });
});

describe("SurfHissLoop", () => {
  it("stays a safe no-op when Web Audio is unavailable and preserves shared bus settings", () => {
    const bus = getSharedAudioBus();
    const prevMuted = bus.isSfxMuted();
    const prevVol = bus.getMasterVolume();
    try {
      bus.setSfxMuted(true);
      assert.equal(bus.isSfxMuted(), true);
      assert.equal(bus.getSfxGainValue(), 0);
      bus.setSfxMuted(false);
      assert.equal(bus.isSfxMuted(), false);
      bus.setMasterVolume(0.5);
      assert.equal(bus.getMasterVolume(), 0.5);

      const loop = new SurfHissLoop();
      loop.update(0.1, 1200);
      loop.update(0, 800);
      loop.stop();
    } finally {
      bus.setSfxMuted(prevMuted);
      bus.setMasterVolume(prevVol);
    }
  });
});

describe("SurfHissLoop with a running audio context", () => {
  /** A fake context whose nodes record what the loop does to them. */
  function installFake(state: string) {
    const previous: unknown = Reflect.get(globalThis, "AudioContext");
    const log = {
      starts: 0,
      stops: 0,
      targets: new Array<number>(),
      buffers: 0,
    };
    const param = () => ({
      value: 0,
      setValueAtTime() {},
      exponentialRampToValueAtTime() {},
      setTargetAtTime: (v: number) => log.targets.push(v),
    });
    const node = () => ({
      type: "",
      buffer: null,
      loop: false,
      connect: (t: unknown) => t,
      disconnect() {},
      gain: param(),
      frequency: param(),
      Q: param(),
      start: () => log.starts++,
      stop: () => log.stops++,
    });
    const fake = {
      currentTime: 2,
      state,
      sampleRate: 8000,
      destination: {},
      createGain: node,
      createBiquadFilter: node,
      createBufferSource: node,
      createBuffer: (_c: number, length: number) => {
        log.buffers++;
        return { getChannelData: () => new Float32Array(length) };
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
      log,
      restore() {
        resetSharedAudioBusForTests();
        Reflect.set(globalThis, "AudioContext", previous);
      },
    };
  }

  it("builds the graph once, glides it toward the level, and stops on silence", () => {
    const fake = installFake("running");
    try {
      const loop = new SurfHissLoop();
      loop.update(0.3, 1500);
      loop.update(0.5, 1800);
      assert.equal(fake.log.starts, 1);
      assert.equal(fake.log.buffers, 1);
      assert.deepEqual(fake.log.targets, [0.3, 1500, 0.5, 1800]);
      loop.update(0, 0);
      assert.equal(fake.log.stops, 1);
      loop.update(0, 0);
      assert.equal(fake.log.stops, 1);
      // A later ride rebuilds the graph on the same context.
      loop.update(0.2, 900);
      assert.equal(fake.log.starts, 2);
      loop.stop();
      loop.stop();
    } finally {
      fake.restore();
    }
  });

  it("stays silent while the context is suspended", () => {
    const fake = installFake("suspended");
    try {
      const loop = new SurfHissLoop();
      loop.update(0.4, 1000);
      assert.equal(fake.log.starts, 0);
    } finally {
      fake.restore();
    }
  });
});
