// Procedural Web Audio contact sounds for beach and pool volleyball.
// Routes every cue through the shared SFX bus (getSharedAudioBus) so global
// mute and master volume reach it; returns false silently when audio is
// unavailable or suspended.

import { getSharedAudioBus } from "./audioBus.ts";

/** Physical contact events emitted during a volleyball rally. */
export type VolleyContact = "serve" | "hit" | "net" | "sand" | "miss";

/** Optional injection hooks so tests can pass a fake AudioContext. */
export type VolleyAudioDeps = {
  getContext?: () => AudioContext | null;
  getDestination?: () => AudioNode | null;
};

const noiseBuffers = new WeakMap<AudioContext, AudioBuffer>();

/** One second of white noise cached per AudioContext so contacts reuse it. */
function noiseBuffer(ctx: AudioContext): AudioBuffer {
  let buf = noiseBuffers.get(ctx);
  if (!buf) {
    const length = Math.max(1, Math.floor(ctx.sampleRate));
    buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buf);
  }
  return buf;
}

/** Contact strength clamped to 0.1..1 (never fully silent); NaN means full. */
function clampLevel(level: number): number {
  if (!Number.isFinite(level)) return 1;
  return Math.min(1, Math.max(0.1, level));
}

/** A pitch sweep from `f0` to `f1` Hz over `duration` seconds with an
 * exponential decay from `gainValue`, starting `offset` seconds from now. */
function playTone(
  ctx: AudioContext,
  dest: AudioNode,
  type: OscillatorType,
  f0: number,
  f1: number,
  gainValue: number,
  duration: number,
  offset = 0,
): void {
  const start = ctx.currentTime + offset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), start + duration);
  gain.gain.setValueAtTime(gainValue, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(dest);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/** A filtered noise burst: the filter sweeps `f0` to `f1` Hz (fixed when
 * equal) at resonance `q`, decaying from `gainValue` over `duration` seconds. */
function playNoise(
  ctx: AudioContext,
  dest: AudioNode,
  filterType: BiquadFilterType,
  f0: number,
  f1: number,
  q: number,
  gainValue: number,
  duration: number,
  offset = 0,
): void {
  const start = ctx.currentTime + offset;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(f0, start);
  if (f1 !== f0) {
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(20, f1),
      start + duration,
    );
  }
  filter.Q.setValueAtTime(q, start);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainValue, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  src.connect(filter).connect(gain).connect(dest);
  src.start(start);
  src.stop(start + duration + 0.02);
}

/** Synthesize a single volleyball contact routed through the shared SFX bus.
 * Returns `true` when scheduled, `false` when Web Audio is unavailable,
 * suspended, or throws. */
export function playVolleyContact(
  kind: VolleyContact,
  level = 1,
  deps?: VolleyAudioDeps,
): boolean {
  let ctx: AudioContext | null;
  let dest: AudioNode | null;
  try {
    const bus = deps ? null : getSharedAudioBus();
    ctx = deps?.getContext ? deps.getContext() : (bus?.getContext() ?? null);
    dest = deps?.getDestination
      ? deps.getDestination()
      : (bus?.getSfxDestination() ?? null);
    if (!ctx || !dest || ctx.state !== "running") return false;

    const k = clampLevel(level);
    switch (kind) {
      case "serve":
        // Bright overhand palm slap with hollow pneumatic pop.
        playTone(ctx, dest, "sine", 230, 88, 0.34 * k, 0.12);
        playTone(ctx, dest, "triangle", 420, 190, 0.12 * k, 0.05);
        playNoise(ctx, dest, "bandpass", 2100, 1800, 1.4, 0.16 * k, 0.055);
        break;
      case "hit":
        // Warm forearm/hand leather thump with crisp top slap.
        playTone(ctx, dest, "sine", 185, 68, 0.3 * k, 0.13);
        playNoise(ctx, dest, "bandpass", 1550, 1200, 1.1, 0.12 * k, 0.05);
        break;
      case "net":
        // Damped nylon cord twang with short mesh rustle.
        playTone(ctx, dest, "triangle", 310, 255, 0.18 * k, 0.18);
        playTone(ctx, dest, "triangle", 465, 390, 0.08 * k, 0.11);
        playNoise(ctx, dest, "bandpass", 2400, 1600, 2.2, 0.11 * k, 0.12);
        break;
      case "sand":
        // Muffled dry thud and granular sand scatter.
        playTone(ctx, dest, "sine", 115, 48, 0.24 * k, 0.09);
        playNoise(ctx, dest, "lowpass", 680, 320, 0.8, 0.16 * k, 0.11);
        playNoise(
          ctx,
          dest,
          "bandpass",
          1900,
          1400,
          1.0,
          0.08 * k,
          0.16,
          0.015,
        );
        break;
      case "miss":
        // Airy whiff swoosh and muted off-angle graze.
        playNoise(ctx, dest, "bandpass", 900, 420, 1.6, 0.14 * k, 0.14);
        playTone(ctx, dest, "sine", 130, 78, 0.1 * k, 0.09);
        break;
    }
    return true;
  } catch {
    return false;
  }
}
