// Procedural Web Audio contact cues and zero-allocation frame stepping for the
// Courtside Club tennis minigame. Synthesizes distinct racket serve/return
// strikes, clay-court bounces, net cord contact, missed returns, and point
// reset cues through the shared SFX bus so master/SFX mute and volume apply.

import type { Outcome, Swing } from "../game/minigames/tennis.ts";
import { getSharedAudioBus } from "./audioBus.ts";

/** Match phase values mirrored from the courtside tennis session. */
export type TennisPhase = "off" | "incoming" | "outgoing" | "between" | "over";

/** Normalized flight position where the ball bounces on the clay court. */
export const BOUNCE_FRACTION = 0.7;

/** Duration in seconds of the player's outgoing return flight. */
export const OUTGOING_SECONDS = 0.9;

/** Distinct contact and transition cues emitted during a tennis match. */
export type TennisCueKind =
  "serve" | "return" | "bounce" | "net" | "miss" | "reset";

/** A single scheduled cue entry in the reusable frame cue buffer. */
export type TennisCue = {
  kind: TennisCueKind;
  gain: number;
};

/** Input snapshot passed once per frame to {@link stepTennisAudio}. */
export type TennisAudioSnapshot = {
  phase: TennisPhase;
  /** Start time (ms, same clock as `now`) of the current ball flight. */
  since: number;
  /** Time (ms) an incoming ball reaches the player. */
  arrives: number;
  /** The session clock (ms). */
  now: number;
  /** Returns so far in this point; 0 means the next incoming ball is a serve. */
  rally: number;
  lastSwing: Swing | null;
  lastOutcome: Outcome | null;
};

/** Mutable state owned by the caller so `useFrame` allocates nothing. */
export type TennisAudioState = {
  /** Phase seen last frame, to detect transitions. */
  prevPhase: TennisPhase;
  /** `since` seen last frame; a change means a new flight began. */
  lastSince: number;
  /** `since` of the flight whose bounce already played (-1 none), so each
   * flight bounces once. */
  bouncedSince: number;
  /** Pre-allocated cue buffer; read entries `0 .. cueCount - 1`. */
  cues: TennisCue[];
  /** Number of cues written during the latest {@link stepTennisAudio} call. */
  cueCount: number;
};

/** Clamps to 0..1; NaN and infinities count as 0. */
const clamp01 = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

/** Appends a cue (gain clamped to 0..1) to the reusable buffer, recycling an
 * existing slot so steady play allocates nothing. */
function pushCue(
  state: TennisAudioState,
  kind: TennisCueKind,
  gain: number,
): void {
  const idx = state.cueCount;
  const clamped = clamp01(gain);
  const slot = state.cues[idx];
  if (slot) {
    slot.kind = kind;
    slot.gain = clamped;
  } else {
    state.cues.push({ kind, gain: clamped });
  }
  state.cueCount = idx + 1;
}

/** Creates initial tennis audio state with pre-allocated cue slots. */
export function newTennisAudioState(): TennisAudioState {
  return {
    prevPhase: "off",
    lastSince: -1,
    bouncedSince: -1,
    cues: [
      { kind: "serve", gain: 0 },
      { kind: "bounce", gain: 0 },
    ],
    cueCount: 0,
  };
}

/** Clears latched flight and phase markers when leaving the court. */
export function resetTennisAudio(state: TennisAudioState): void {
  state.prevPhase = "off";
  state.lastSince = -1;
  state.bouncedSince = -1;
  state.cueCount = 0;
}

/**
 * Advances tennis contact audio for one frame. Mutates `state` and its reusable
 * `cues` array in place so calling it inside `useFrame` produces zero heap
 * allocations.
 */
export function stepTennisAudio(
  state: TennisAudioState,
  snap: TennisAudioSnapshot,
): TennisAudioState {
  state.cueCount = 0;
  if (snap.phase === "off") {
    resetTennisAudio(state);
    return state;
  }

  const phaseChanged = snap.phase !== state.prevPhase;
  const sinceChanged = snap.since !== state.lastSince;

  if (phaseChanged || sinceChanged) {
    const prev = state.prevPhase;
    state.prevPhase = snap.phase;
    state.lastSince = snap.since;
    state.bouncedSince = -1;

    if (snap.phase === "incoming") {
      if (prev === "between" || prev === "over") {
        pushCue(state, "reset", 0.55);
      }
      if (snap.rally === 0) {
        pushCue(state, "serve", 1);
      } else {
        pushCue(state, "return", 0.85);
      }
    } else if (snap.phase === "outgoing") {
      const gain = snap.lastSwing === "perfect" ? 1 : 0.9;
      pushCue(state, "return", gain);
    } else if (snap.phase === "between") {
      if (snap.lastOutcome === "winner") {
        pushCue(state, "return", 1);
      } else if (snap.lastSwing === "early") {
        pushCue(state, "net", 0.9);
      } else {
        pushCue(state, "miss", 0.85);
      }
    } else if (snap.phase === "over") {
      pushCue(state, "reset", 0.7);
    }
  }

  // Trigger the clay-court bounce once per flight as the ball hits the surface.
  if (
    (snap.phase === "incoming" || snap.phase === "outgoing") &&
    state.bouncedSince !== snap.since
  ) {
    const total =
      snap.phase === "incoming"
        ? snap.arrives - snap.since
        : OUTGOING_SECONDS * 1000;
    if (total > 0 && (snap.now - snap.since) / total >= BOUNCE_FRACTION) {
      state.bouncedSince = snap.since;
      pushCue(state, "bounce", snap.phase === "incoming" ? 1 : 0.72);
    }
  }

  return state;
}

// Cache a short white-noise buffer per AudioContext to avoid regenerating
// sample arrays on every contact cue.
const noiseBuffers = new WeakMap<AudioContext, AudioBuffer>();

/** The cached 0.25 s noise buffer for `ctx`, built once from a fixed-seed
 * linear congruential generator. */
function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const existing = noiseBuffers.get(ctx);
  if (existing) return existing;
  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.25));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Deterministic PRNG keeps synthesis repeatable across runs/tests.
  let seed = 0x1a2b3c4d;
  for (let i = 0; i < length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed / 0xffffffff) * 2 - 1;
  }
  noiseBuffers.set(ctx, buffer);
  return buffer;
}

/** Band-shaped noise burst at audio time `now`: filter `filterType` at
 * `frequency` Hz and resonance `q`, decaying from `peak` over `duration` s. */
function playNoiseBurst(
  ctx: AudioContext,
  dest: AudioNode,
  now: number,
  duration: number,
  filterType: BiquadFilterType,
  frequency: number,
  q: number,
  peak: number,
): void {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(Math.max(0.0001, peak), now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  src.connect(filter).connect(gain).connect(dest);
  src.start(now);
  src.stop(now + duration + 0.01);
}

/** An oscillator sweep `startFreq` to `endFreq` Hz decaying from `peak` over
 * `duration` seconds, starting at audio time `now`. */
function playTone(
  ctx: AudioContext,
  dest: AudioNode,
  now: number,
  type: OscillatorType,
  startFreq: number,
  endFreq: number,
  duration: number,
  peak: number,
): void {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(
    Math.max(20, endFreq),
    now + duration,
  );
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain).connect(dest);
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

/**
 * Synthesizes a single tennis contact or transition cue and routes it through
 * the shared SFX bus so global mute and volume settings apply automatically.
 */
export function playTennisCue(kind: TennisCueKind, gainScale = 1): void {
  const scale = clamp01(gainScale);
  if (scale <= 0) return;

  const bus = getSharedAudioBus();
  const ctx = bus.getContext();
  const dest = bus.getSfxDestination();
  if (!ctx || !dest || ctx.state !== "running") return;

  const now = ctx.currentTime;
  switch (kind) {
    case "serve":
      // Taut string pop + frame punch + quick racket air whoosh.
      playTone(ctx, dest, now, "triangle", 320, 105, 0.095, 0.28 * scale);
      playTone(ctx, dest, now, "sine", 780, 290, 0.055, 0.12 * scale);
      playNoiseBurst(
        ctx,
        dest,
        now,
        0.085,
        "bandpass",
        1850,
        1.4,
        0.24 * scale,
      );
      break;
    case "return":
      // Tight sweet-spot string crack with crisp mid-high body.
      playTone(ctx, dest, now, "triangle", 260, 96, 0.075, 0.24 * scale);
      playNoiseBurst(ctx, dest, now, 0.06, "bandpass", 2200, 1.8, 0.2 * scale);
      break;
    case "bounce":
      // Soft damped clay-court thud with a subtle grit brush.
      playTone(ctx, dest, now, "sine", 215, 88, 0.08, 0.2 * scale);
      playNoiseBurst(ctx, dest, now, 0.045, "lowpass", 950, 0.9, 0.07 * scale);
      break;
    case "net":
      // Damped cord slap and short nylon tape twang.
      playTone(ctx, dest, now, "sawtooth", 190, 68, 0.11, 0.14 * scale);
      playNoiseBurst(ctx, dest, now, 0.07, "highpass", 1450, 1.2, 0.16 * scale);
      break;
    case "miss":
      // Airy whiff swoosh and soft descending muted tone.
      playNoiseBurst(ctx, dest, now, 0.14, "bandpass", 920, 2.2, 0.11 * scale);
      playTone(ctx, dest, now, "sine", 240, 120, 0.16, 0.08 * scale);
      break;
    case "reset":
      // Brief soft ready cue as the point resets.
      playTone(ctx, dest, now, "sine", 520, 440, 0.07, 0.09 * scale);
      playTone(ctx, dest, now + 0.055, "sine", 660, 620, 0.065, 0.07 * scale);
      break;
  }
}
