// Phantom distant police siren for psychedelic/acid rush during city play.
// Synthesizes a faint, muffled Doppler sweep on the shared SFX bus; pure
// parameter mapping (`phantomSirenParams`) is exported for Node tests.
import { getSharedAudioBus } from "./audioBus.ts";

const clamp01 = (x: number) =>
  Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;

/** Quiet peak gain so the phantom siren stays atmospheric, never startling. */
const MAX_GAIN = 0.06;

/** Instantaneous oscillator and low-pass parameters for one moment in time. */
export type PhantomSirenParams = {
  gain: number;
  freqHz: number;
  cutoffHz: number;
};

/** Pure mapping from intensity (0..1) and elapsed seconds to siren tone. */
export function phantomSirenParams(
  level: number,
  timeSec: number,
): PhantomSirenParams {
  const k = clamp01(level);
  const t = Number.isFinite(timeSec) ? timeSec : 0;
  if (k <= 0) return { gain: 0, freqHz: 600, cutoffHz: 450 };
  // Slow wail + subtle Doppler drift (under 0.5 Hz, muffled behind low-pass).
  const wail = Math.sin(t * 2.1);
  const doppler = Math.sin(t * 0.45);
  return {
    gain: MAX_GAIN * k * (0.65 + 0.35 * Math.max(0, doppler)),
    freqHz: 620 + 130 * wail + 45 * doppler,
    cutoffHz: 520 + 380 * (0.5 + 0.5 * doppler),
  };
}

let osc: OscillatorNode | null = null;
let filter: BiquadFilterNode | null = null;
let gain: GainNode | null = null;
let activeLevel = 0;

/** Eases the phantom siren oscillator toward `level` (0 stops it). */
export function setPhantomSirenLevel(level: number, timeSec = 0): void {
  const k = clamp01(level);
  if (k <= 0 && activeLevel <= 0) return;
  activeLevel = k;
  const bus = getSharedAudioBus();
  const ctx = bus.getContext();
  const dest = bus.getSfxDestination();
  if (!ctx || !dest || ctx.state !== "running") return;

  if (k <= 0) {
    if (gain) {
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.35);
    }
    return;
  }

  try {
    if (!osc || !filter || !gain) {
      osc = ctx.createOscillator();
      osc.type = "triangle";
      filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.start();
    }
    const p = phantomSirenParams(k, timeSec);
    const now = ctx.currentTime;
    osc.frequency.setTargetAtTime(p.freqHz, now, 0.12);
    filter.frequency.setTargetAtTime(p.cutoffHz, now, 0.25);
    gain.gain.setTargetAtTime(p.gain, now, 0.35);
  } catch {
    /* ignore audio context failures in headless/restricted environments */
  }
}

/** Disposes the phantom siren nodes (called on unmount / tests). */
export function stopPhantomSiren(): void {
  activeLevel = 0;
  try {
    osc?.stop();
    osc?.disconnect();
    filter?.disconnect();
    gain?.disconnect();
  } catch {
    /* ignore already stopped nodes */
  }
  osc = null;
  filter = null;
  gain = null;
}
