// Test support: a running fake AudioContext whose nodes accept any param and
// count start/stop calls, so audio code can be driven end to end in Node.
import { resetSharedAudioBusForTests } from "./audioBus.ts";
import { toAudioContext } from "./fakeAudioContext.ts";

/** What the fake context saw: start()/stop() call counts, the kind of each
 * node created in order ("gain", "osc", ...), and the nodes themselves. */
export type Rec = {
  started: number;
  stopped: number;
  created: string[];
  /** Every node made, so a test can fire its onended by hand. */
  nodes: {
    loop: boolean;
    onended: (() => void) | null;
    frequency: { target: number };
  }[];
};

/** A fresh, empty recorder. */
export function newRec(): Rec {
  return { started: 0, stopped: 0, created: [], nodes: [] };
}

/** A context whose nodes accept any param and count start/stop calls. */
export function makeRecordingContext(rec: Rec): AudioContext {
  const param = (v = 1) => {
    const p = {
      value: v,
      /** The last setTargetAtTime goal, so tests can see a live change. */
      target: v,
      setValueAtTime: () => {},
      linearRampToValueAtTime: () => {},
      exponentialRampToValueAtTime: () => {},
      setTargetAtTime: (v: number) => {
        p.target = v;
      },
      cancelScheduledValues: () => {},
    };
    return p;
  };
  const noEnd: (() => void) | null = null;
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
      onended: noEnd,
      stop: () => {
        rec.stopped++;
      },
    };
    rec.nodes.push(n);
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

/** Runs `fn` with `globalThis.AudioContext` swapped for the recording fake and
 * the shared bus reset before and after, so tests neither leak state nor need
 * a real browser. Restores the previous constructor even if `fn` throws. */
export function withRunningAudio(fn: (rec: Rec) => void): void {
  const prev = Reflect.get(globalThis, "AudioContext");
  const rec = newRec();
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
