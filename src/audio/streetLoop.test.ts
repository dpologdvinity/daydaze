// Recorded loops respect the audio unlock, stop after a fade, and do not
// start after an asynchronous load that was canceled by leaving the street.
import assert from "node:assert/strict";
import test from "node:test";
import { resetSharedAudioBusForTests } from "./audioBus.ts";
import { toAudioContext } from "./fakeAudioContext.ts";
import { setLoop } from "./soundFiles.ts";

test("street loops fade out and a canceled pending decode cannot start a source", async (t) => {
  const previous: unknown = Reflect.get(globalThis, "AudioContext");
  const starts: number[] = [];
  const stops: number[] = [];
  const targets: number[] = [];
  const rates: number[] = [];
  const requests: string[] = [];
  let sourceAlreadyStopped = false;
  const node = () => ({
    connect: (target: unknown) => target,
    disconnect: () => {},
    gain: { value: 1, setTargetAtTime: (level: number) => targets.push(level) },
    playbackRate: {
      value: 1,
      setTargetAtTime: (rate: number) => rates.push(rate),
    },
    start: () => starts.push(1),
    stop: (at: number) => {
      stops.push(at);
      if (sourceAlreadyStopped)
        throw new DOMException("Stopped", "InvalidStateError");
    },
  });
  const fake = {
    currentTime: 10,
    state: "running",
    destination: {},
    createGain: node,
    createBufferSource: node,
    decodeAudioData: () => Promise.resolve({}),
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
  t.after(() => {
    setLoop("night-market-crowd", 0);
    setLoop("night-market-sizzle", 0);
    resetSharedAudioBusForTests();
    Reflect.set(globalThis, "AudioContext", previous);
  });
  t.mock.method(globalThis, "fetch", async (url: string) => {
    requests.push(url);
    return url.includes("ice-cream-jingle")
      ? new Response(null, { status: 404 })
      : new Response(new Uint8Array([0]));
  });
  setLoop("night-market-crowd", 0.2);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(starts.length, 1);
  setLoop("night-market-crowd", 0.4, 1.25);
  assert.equal(targets.at(-1), 0.4);
  assert.equal(rates.at(-1), 1.25);
  assert.equal(starts.length, 1);
  setLoop("night-market-crowd", 0);
  assert.equal(targets.at(-1), 0);
  assert.deepEqual(stops, [10.5]);
  setLoop("night-market-sizzle", 0.2);
  setLoop("night-market-sizzle", 0);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(starts.length, 1);

  setLoop("night-market-crowd", 0.2);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(starts.length, 2);
  fake.state = "suspended";
  sourceAlreadyStopped = true;
  setLoop("night-market-crowd", 0);
  assert.deepEqual(stops, [10.5, 0]);
  fake.state = "running";
  sourceAlreadyStopped = false;

  setLoop("ice-cream-jingle", 0.2);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(requests.slice(-2), [
    "/audio/ice-cream-jingle.ogg",
    "/audio/ice-cream-jingle.mp3",
  ]);
  assert.equal(starts.length, 2);
  setLoop("ice-cream-jingle", 0.2);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(
    requests.filter((url) => url.includes("ice-cream-jingle")).length,
    2,
  );
  setLoop("ice-cream-jingle", 0);
});
