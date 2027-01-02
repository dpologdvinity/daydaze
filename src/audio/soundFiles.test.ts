// Recorded sound routing, cancellation, and cleanup with a fake Web Audio clock.
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { type TestContext, test } from "node:test";
import { getSharedAudioBus, resetSharedAudioBusForTests } from "./audioBus.ts";
import {
  playCachedSound,
  playControlledSoundFile,
  playSoundFile,
  preloadSounds,
  setAmbienceDuck,
  setFileAmbience,
  setLoop,
} from "./soundFiles.ts";

class FakeNode {
  target: FakeNode | undefined;
  disconnected = false;

  connect(target: FakeNode): FakeNode {
    this.target = target;
    return target;
  }

  disconnect(): void {
    this.disconnected = true;
  }
}

class FakeGain extends FakeNode {
  changes: number[][] = [];
  cancellations: number[] = [];
  gain = {
    value: 1,
    cancelScheduledValues: (time: number) => this.cancellations.push(time),
    setTargetAtTime: (...values: number[]) => this.changes.push(values),
  };
}

class FakeSource extends FakeNode {
  onended: (() => void) | undefined;
  buffer: ArrayBuffer | undefined;
  starts = 0;
  stops: (number | undefined)[] = [];
  loop = false;
  alreadyStopped = false;
  rateChanges: number[][] = [];
  playbackRate = {
    value: 1,
    setTargetAtTime: (...values: number[]) => this.rateChanges.push(values),
  };

  start(): void {
    this.starts++;
  }

  stop(time?: number): void {
    this.stops.push(time);
    if (this.alreadyStopped) throw new Error("source already stopped");
  }
}

function useAudio(t: TestContext, unavailable: readonly string[] = []) {
  const sources: FakeSource[] = [];
  let state: AudioContextState = "suspended";
  const originalContext: unknown = Reflect.get(globalThis, "AudioContext");
  class FakeContext {
    currentTime = 5;
    destination = new FakeNode();

    get state() {
      return state;
    }

    createGain() {
      return new FakeGain();
    }

    createBufferSource() {
      const source = new FakeSource();
      sources.push(source);
      return source;
    }

    decodeAudioData(bytes: ArrayBuffer) {
      return Promise.resolve(bytes);
    }
  }

  Reflect.set(globalThis, "AudioContext", FakeContext);
  resetSharedAudioBusForTests();
  t.after(() => {
    resetSharedAudioBusForTests();
    if (originalContext === undefined)
      Reflect.deleteProperty(globalThis, "AudioContext");
    else Reflect.set(globalThis, "AudioContext", originalContext);
  });

  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", (url: string) => {
    requests.push(url);
    return Promise.resolve(
      url.endsWith(".ogg") || unavailable.some((id) => url.includes(id))
        ? new Response(null, { status: 404 })
        : new Response(new Uint8Array([1, 2, 3])),
    );
  });

  return {
    sources,
    requests,
    setState(next: AudioContextState) {
      state = next;
    },
  };
}

test("spatial recordings respect unlock, late gain, cancellation and node lifetime", async (t) => {
  const { sources, requests, setState } = useAudio(t, ["street-bag"]);
  assert.equal(await playControlledSoundFile("street-coffee"), undefined);
  assert.equal(requests.length, 0);
  setState("running");

  let volume = 0.4;
  const cancelled = playControlledSoundFile("street-coffee", () => volume);
  volume = -1;
  assert.equal(await cancelled, undefined);
  assert.equal(sources.length, 0);
  assert.deepEqual(requests, [
    "/audio/street-coffee.ogg",
    "/audio/street-coffee.mp3",
  ]);

  const pending = playControlledSoundFile("street-coffee", () => volume);
  volume = 2;
  const playback = await pending;
  assert.ok(playback);
  const source = sources[0];
  assert.ok(source?.buffer);
  const level = source.target;
  assert.ok(level instanceof FakeGain);
  assert.equal(source.starts, 1);
  assert.equal(level.gain.value, 1);
  assert.equal(level.target, getSharedAudioBus().getSfxDestination());
  assert.equal(requests.length, 2, "the decoded file is reused");

  playback.setGain(0.3);
  playback.setGain(-1);
  playback.setGain(2);
  assert.deepEqual(level.changes, [
    [0.3, 5, 0.1],
    [0, 5, 0.1],
    [1, 5, 0.1],
  ]);
  playback.stop();
  assert.deepEqual(source.stops, [undefined]);
  assert.ok(source.onended);
  source.onended();
  playback.stop();
  playback.setGain(0.5);
  assert.deepEqual(source.stops, [undefined]);
  assert.equal(level.changes.length, 3);
  assert.equal(source.disconnected, true);
  assert.equal(level.disconnected, true);

  const suspending = playControlledSoundFile("street-register", 0.5);
  setState("suspended");
  assert.equal(await suspending, undefined);
  assert.equal(sources.length, 1);
  setState("running");
  assert.equal(await playSoundFile("street-register", 0.5), undefined);
  assert.equal(sources[1]?.starts, 1);
  const registerGain = sources[1]?.target;
  assert.ok(registerGain instanceof FakeGain);
  assert.equal(registerGain.gain.value, 0.5);

  assert.equal(await playControlledSoundFile("street-bag"), undefined);
  assert.equal(await playControlledSoundFile("street-bag"), undefined);
  assert.equal(requests.filter((url) => url.includes("street-bag")).length, 2);
  assert.equal(sources.length, 2);
});

test("world loops use the latest level and rate and stop even while suspended", async (t) => {
  const { sources, requests, setState } = useAudio(t, ["tire-hum"]);
  setLoop("street-grill", 0.2);
  assert.equal(requests.length, 0);
  setState("running");

  setLoop("street-grill", 0.2);
  setLoop("street-grill", 0);
  await setImmediate();
  assert.equal(sources.length, 0);
  assert.equal(requests.length, 2);

  setLoop("street-grill", 0.3);
  setLoop("street-grill", 0.4, 1.1);
  await setImmediate();
  const source = sources[0];
  assert.ok(source?.loop);
  assert.equal(source.playbackRate.value, 1.1);
  const gain = source.target;
  assert.ok(gain instanceof FakeGain);
  assert.equal(gain.gain.value, 0.4);
  setLoop("street-grill", 0.1, 0.8);
  assert.deepEqual(gain.changes, [[0.1, 5, 0.15]]);
  assert.deepEqual(source.rateChanges, [[0.8, 5, 0.15]]);
  setLoop("street-grill", 0);
  assert.deepEqual(source.stops, [5.5]);

  setLoop("street-grill", 0.2);
  await setImmediate();
  setState("suspended");
  const restarted = sources[1];
  assert.ok(restarted);
  restarted.alreadyStopped = true;
  setLoop("street-grill", 0);
  assert.deepEqual(restarted.stops, [0]);

  setState("running");
  setLoop("tire-hum", 0.2);
  await setImmediate();
  setLoop("tire-hum", 0.2);
  await setImmediate();
  assert.equal(requests.filter((url) => url.includes("tire-hum")).length, 2);
  assert.equal(sources.length, 2);
});

test("preloads feed immediate playback and a cold step allows its fallback", async (t) => {
  const { sources, requests, setState } = useAudio(t);
  preloadSounds(["footstep-wood"]);
  assert.equal(requests.length, 0);
  assert.equal(playCachedSound("footstep-pavement"), false);
  setState("running");

  assert.equal(playCachedSound("footstep-grass"), false);
  assert.equal(playCachedSound("footstep-pavement"), false);
  preloadSounds(["footstep-wood"]);
  await setImmediate();
  assert.equal(playCachedSound("footstep-pavement"), true);
  assert.equal(playCachedSound("footstep-wood", 2, 0.9), true);
  assert.equal(sources[1]?.playbackRate.value, 0.9);
  const gain = sources[1]?.target;
  assert.ok(gain instanceof FakeGain);
  assert.equal(gain.gain.value, 1);
});

test("file ambience ignores superseded loads and routes music separately", async (t) => {
  const { sources, setState } = useAudio(t, ["creek"]);
  assert.deepEqual(await setFileAmbience({ beach: 0.4 }), new Set());
  setState("running");
  const stale = setFileAmbience({ beach: 0.4 });
  const current = setFileAmbience({
    "music-boardwalk": 0.2,
    park: 0.3,
    creek: 0.1,
  });
  await stale;
  assert.deepEqual(await current, new Set(["creek"]));
  assert.equal(sources.length, 2);

  const music = sources.find((source) =>
    Object.is(source.target?.target, getSharedAudioBus().getMusicDestination()),
  );
  const park = sources.find((source) =>
    Object.is(source.target?.target, getSharedAudioBus().getSfxDestination()),
  );
  assert.ok(music?.loop && park?.loop);
  await setFileAmbience({ park: 0.4 });
  assert.deepEqual(music.stops, [8]);
  const parkGain = park.target;
  assert.ok(parkGain instanceof FakeGain);
  assert.deepEqual(parkGain.cancellations, [5]);
  assert.deepEqual(parkGain.changes, [
    [0.3, 5, 0.5],
    [0.4, 5, 0.5],
  ]);

  setState("suspended");
  await setFileAmbience({ park: 0.4 });
  assert.equal(park.stops.length, 0);
  park.alreadyStopped = true;
  await setFileAmbience({});
  assert.deepEqual(park.stops, [0]);
});

test("setAmbienceDuck scales non-music ambience loops without touching music beds", async (t) => {
  const { sources, setState } = useAudio(t, []);
  setState("running");
  await setFileAmbience({ "music-boardwalk": 0.2, park: 0.4 });
  const music = sources.find((source) =>
    Object.is(source.target?.target, getSharedAudioBus().getMusicDestination()),
  );
  const park = sources.find((source) =>
    Object.is(source.target?.target, getSharedAudioBus().getSfxDestination()),
  );
  assert.ok(music?.target instanceof FakeGain);
  assert.ok(park?.target instanceof FakeGain);

  setAmbienceDuck(0.5);
  assert.deepEqual(park.target.changes.at(-1), [0.2, 5, 0.5]);
  // music bed stays untouched
  assert.deepEqual(music.target.changes, [[0.2, 5, 0.5]]);

  // restoring to 1 brings the park bed back to full level
  setAmbienceDuck(1);
  assert.deepEqual(park.target.changes.at(-1), [0.4, 5, 0.5]);
  // clean up
  await setFileAmbience({});
});
