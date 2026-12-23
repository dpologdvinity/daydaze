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
  const node = () => ({
    connect: (target: unknown) => target,
    disconnect: () => {},
    gain: { value: 1, setTargetAtTime: (level: number) => targets.push(level) },
    playbackRate: { value: 1, setTargetAtTime: () => {} },
    start: () => starts.push(1),
    stop: (at: number) => stops.push(at),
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
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(new Uint8Array([0])),
  );
  setLoop("night-market-crowd", 0.2);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(starts.length, 1);
  setLoop("night-market-crowd", 0);
  assert.equal(targets.at(-1), 0);
  assert.deepEqual(stops, [10.5]);
  setLoop("night-market-sizzle", 0.2);
  setLoop("night-market-sizzle", 0);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(starts.length, 1);
});
