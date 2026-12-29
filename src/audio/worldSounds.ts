/**
 * The world's sounds, all synthesized: footsteps, a whoosh through doors, a
 * soft UI tick, a bank alarm bell and police sirens, and looping ambience
 * beds (city hum, surf, aquarium bubbles, haunted wind, rink air). Routes
 * through the shared audio bus SFX channel so the global mute reaches it.
 * Nothing here throws when audio is missing.
 */

import { playCachedSound } from "./soundFiles.ts";
import { getSharedAudioBus } from "./audioBus.ts";
import { rainAudioLevels } from "../game/city/weather/storm.ts";

/** Synthesized looping beds (the recorded-file beds are AmbienceId in
 * ambience.ts). */
export type Ambience = "city" | "beach" | "aquarium" | "rink" | "haunted";
import type { Surface } from "../game/core/surface.ts";
export type { Surface } from "../game/core/surface.ts";

/** The context and SFX destination to synthesize into, or null when audio is
 * missing, suspended (not yet unlocked by a user gesture) or errors. Every
 * synth here starts with this check, so none of them throws. */
export function sfx(): { ctx: AudioContext; dest: AudioNode } | null {
  try {
    const bus = getSharedAudioBus();
    const ctx = bus.getContext();
    const dest = bus.getSfxDestination();
    if (!ctx || !dest || ctx.state !== "running") return null;
    return { ctx, dest };
  } catch {
    return null;
  }
}

/** Cache of the shared noise buffer, per context. */
const noiseBuffers = new WeakMap<AudioContext, AudioBuffer>();

/** Two seconds of white noise per context, made once and looped or sliced. */
function noiseBuffer(ctx: AudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    const length = ctx.sampleRate * 2;
    buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

/** Routes `source` through a gain that starts at `level` and decays
 * exponentially to silence over `sec` seconds from `now`. */
function rampDown(
  source: AudioNode,
  ctx: AudioContext,
  dest: AudioNode,
  level: number,
  sec: number,
  now = ctx.currentTime,
) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(level, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + sec);
  source.connect(gain).connect(dest);
}

/** A filtered noise burst: looped white noise (random start offset so
 * repeats differ) through a `type` biquad at `frequency` Hz and resonance
 * `q`, decaying from `level` over `seconds`, starting `offset` seconds out.
 * The basic building block of footsteps, whooshes and hisses. */
export function burst(
  ctx: AudioContext,
  dest: AudioNode,
  type: BiquadFilterType,
  frequency: number,
  level: number,
  seconds: number,
  offset = 0,
  q = 1,
) {
  const now = ctx.currentTime + offset;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(frequency, now);
  filter.Q.setValueAtTime(q, now);
  source.connect(filter);
  rampDown(filter, ctx, dest, level, seconds, now);
  source.start(now, Math.random() * 1.5);
  source.stop(now + seconds + 0.02);
}

/** A decaying oscillator, sweeping `f0` to `f1` Hz when they differ. */
function tone(
  ctx: AudioContext,
  dest: AudioNode,
  f0: number,
  f1: number,
  level: number,
  sec: number,
) {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.frequency.setValueAtTime(f0, now);
  if (f1 !== f0)
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), now + sec);
  rampDown(osc, ctx, dest, level, sec, now);
  osc.start(now);
  osc.stop(now + sec + 0.02);
}

/** Filter types by index, which the compact STEP_BURSTS rows refer to. */
const TYPES: readonly BiquadFilterType[] = ["bandpass", "lowpass", "highpass"];
/** One noise layer of a footstep: [filter type index into TYPES, Hz, level,
 * seconds, start offset seconds, Q]. Offset and Q are optional. */
type StepBurst = readonly [
  type: number,
  freq: number,
  level: number,
  sec: number,
  offset?: number,
  q?: number,
];

/** Synthesized footstep recipe per surface: layered bursts (gravel has three
 * staggered grains, puddle adds a splash hiss). */
const STEP_BURSTS: Record<string, readonly StepBurst[]> = {
  wood: [[0, 1500, 0.06, 0.035, 0, 1.8]],
  tile: [
    [0, 2700, 0.08, 0.035, 0, 3.2],
    [1, 950, 0.04, 0.025],
  ],
  metal: [[0, 1800, 0.05, 0.025, 0, 2]],
  gravel: [
    [0, 2300, 0.06, 0.028, 0, 1.5],
    [0, 3200, 0.05, 0.032, 0.012, 1.8],
    [0, 1700, 0.04, 0.035, 0.024, 1.2],
  ],
  puddle: [
    [0, 1100, 0.07, 0.055, 0, 2],
    [2, 2600, 0.06, 0.08, 0.01],
  ],
  soft: [[0, 1500, 0.05, 0.11]],
  hard: [
    [1, 880, 0.09, 0.065],
    [0, 2400, 0.03, 0.02],
  ],
};

/** One footstep synthesized for the material underfoot. */
export function playStep(surface: Surface = "hard"): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const pitch = 0.88 + Math.random() * 0.24;

  if (surface === "wood")
    tone(ctx, dest, 340 * pitch, 140 * pitch, 0.11, 0.075);
  else if (surface === "metal") {
    tone(ctx, dest, 820 * pitch, 820 * pitch, 0.05, 0.08);
    tone(ctx, dest, 2460 * pitch, 2460 * pitch, 0.03, 0.06);
  }

  const key =
    surface === "wet"
      ? "puddle"
      : surface === "sand" || surface === "grass"
        ? "soft"
        : surface;
  const bursts = STEP_BURSTS[key] ?? STEP_BURSTS.hard;
  for (const b of bursts) {
    burst(ctx, dest, TYPES[b[0]], b[1] * pitch, b[2], b[3], b[4], b[5]);
  }
  return true;
}

/** A skate's push: a low rolling hiss of wheels on the ground. */
export function playGlide(): boolean {
  const out = sfx();
  if (!out) return false;
  burst(out.ctx, out.dest, "bandpass", 380 + Math.random() * 120, 0.07, 0.32);
  return true;
}

/** Through a door: noise swept up then down, like air rushing past. */
export function playWhoosh(): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.setValueAtTime(1.2, now);
  filter.frequency.setValueAtTime(300, now);
  filter.frequency.exponentialRampToValueAtTime(2400, now + 0.25);
  filter.frequency.exponentialRampToValueAtTime(400, now + 0.6);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.22, now + 0.2);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
  source.connect(filter).connect(gain).connect(dest);
  source.start(now);
  source.stop(now + 0.7);
  return true;
}

/** A car horn: two square tones a third apart, the classic "meep". */
export function playHorn(): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(1800, now);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
  gain.gain.setValueAtTime(0.12, now + 0.32);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
  filter.connect(gain).connect(dest);
  for (const hz of [415, 523]) {
    const osc = ctx.createOscillator();
    osc.type = "square";
    osc.frequency.setValueAtTime(hz, now);
    osc.connect(filter);
    osc.start(now);
    osc.stop(now + 0.42);
  }
  return true;
}

/** Tires locking up: a narrow band of road noise sliding down in pitch over
 * a thin squeal, `seconds` long (a hard stop for someone in the road). */
export function playScreech(seconds = 0.9): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const end = now + Math.min(2, Math.max(0.2, seconds));
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.09, now + 0.05);
  gain.gain.setValueAtTime(0.09, end - 0.25);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  gain.connect(dest);
  const road = ctx.createBufferSource();
  road.buffer = noiseBuffer(ctx);
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 14;
  band.frequency.setValueAtTime(2700, now);
  band.frequency.exponentialRampToValueAtTime(1800, end);
  road.connect(band).connect(gain);
  road.start(now, Math.random() * 0.5);
  road.stop(end + 0.02);
  const squeal = ctx.createOscillator();
  squeal.type = "sawtooth";
  squeal.frequency.setValueAtTime(1250, now);
  squeal.frequency.exponentialRampToValueAtTime(980, end);
  const thin = ctx.createGain();
  thin.gain.value = 0.25;
  squeal.connect(thin).connect(gain);
  squeal.start(now);
  squeal.stop(end + 0.02);
  return true;
}

/** A soft glassy tick for buttons. */
export function playClick(): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(1760, now);
  osc.frequency.exponentialRampToValueAtTime(1320, now + 0.05);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.06, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
  osc.connect(gain).connect(dest);
  osc.start(now);
  osc.stop(now + 0.09);
  return true;
}

/** A prize fanfare: a rising major arpeggio, brighter for a better grade
 * (`level` 0..1), with a sparkle of noise on top. */
export function playFanfare(level: number): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  // C E G C', and a high E for the top grades
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  const count = 3 + Math.round(Math.max(0, Math.min(1, level)) * 2);
  for (let i = 0; i < count; i++) {
    const at = now + i * 0.09;
    const last = i === count - 1;
    const hold = last ? 0.6 : 0.16;
    for (const type of ["square", "triangle"] as const) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(notes[i], at);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.setValueAtTime(type === "square" ? 0.025 : 0.06, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + hold);
      osc.connect(gain).connect(dest);
      osc.start(at);
      osc.stop(at + hold + 0.02);
    }
  }
  burst(ctx, dest, "highpass", 6000, 0.05, 0.5);
  return true;
}

/** A firework bursting far off: a low thump and a crackle, `level` 0..1 by
 * how near it is. */
export function playFireworkBoom(level: number): boolean {
  const out = sfx();
  if (!out || level <= 0) return false;
  const { ctx, dest } = out;
  const l = Math.min(1, level);
  burst(ctx, dest, "lowpass", 160, 0.5 * l, 0.9);
  burst(ctx, dest, "bandpass", 2400, 0.08 * l, 1.4);
  return true;
}

/** A car crash collision: a heavy low impact thump, crunch and metal scrape. */
export function playCrashBoom(level: number): boolean {
  const out = sfx();
  if (!out || level <= 0) return false;
  const { ctx, dest } = out;
  const l = Math.min(1, level);
  burst(ctx, dest, "lowpass", 180, 0.6 * l, 0.8);
  burst(ctx, dest, "bandpass", 1600, 0.25 * l, 0.4);
  burst(ctx, dest, "highpass", 3200, 0.1 * l, 0.2);
  return true;
}

/** The singing shells' notes: a bell-like tone on a pentatonic step
 * (shell 0..3), or a sour low chord for a wrong note (`shell` -1). */
export function playShellNote(shell: number): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const tones =
    shell < 0 ? [196, 207.65] : [[523.25, 587.33, 659.25, 783.99][shell % 4]];
  for (const f of tones)
    for (const [mult, level] of [
      [1, 0.09],
      [2, 0.03],
      [3.01, 0.015],
    ] as const) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f * mult, now);
      gain.gain.setValueAtTime(level, now);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + (shell < 0 ? 0.6 : 1.2),
      );
      osc.connect(gain).connect(dest);
      osc.start(now);
      osc.stop(now + 1.25);
    }
  return true;
}

/** A cat's purr: low rumbling noise pulsing about 25 times a second, in on
 * a breath and out on the next, for `seconds`. */
export function playPurr(seconds: number): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const end = now + Math.max(0.8, Math.min(seconds, 4));
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(180, now);
  const pulse = ctx.createGain();
  pulse.gain.setValueAtTime(0.5, now);
  const lfo = ctx.createOscillator();
  lfo.frequency.setValueAtTime(25, now);
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(0.5, now);
  lfo.connect(depth).connect(pulse.gain);
  const breath = ctx.createGain();
  breath.gain.setValueAtTime(0.0001, now);
  for (let t = now; t < end; t += 1.8) {
    breath.gain.exponentialRampToValueAtTime(0.35, Math.min(t + 0.8, end));
    breath.gain.exponentialRampToValueAtTime(0.12, Math.min(t + 1.8, end));
  }
  breath.gain.exponentialRampToValueAtTime(0.0001, end + 0.1);
  source.connect(filter).connect(pulse).connect(breath).connect(dest);
  source.start(now);
  lfo.start(now);
  source.stop(end + 0.15);
  lfo.stop(end + 0.15);
  return true;
}

/** A bowling ball rolling down the lane: a low rumble for `seconds`,
 * swelling as it goes. */
export function playBowlRoll(seconds: number): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const end = now + Math.max(0.3, Math.min(seconds, 4));
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(140, now);
  filter.frequency.linearRampToValueAtTime(220, end);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.3, now + 0.25);
  gain.gain.setValueAtTime(0.3, end - 0.1);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  source.connect(filter).connect(gain).connect(dest);
  source.start(now);
  source.stop(end + 0.05);
  return true;
}

/** Pins going down: a wooden clatter, fuller and longer the more fall. */
export function playPinCrash(pins: number): boolean {
  const out = sfx();
  if (!out || pins <= 0) return false;
  const { ctx, dest } = out;
  const n = Math.min(10, pins);
  const now = ctx.currentTime;
  // the hit itself, then a scatter of clacks as pins knock each other
  burst(ctx, dest, "bandpass", 900, 0.35, 0.18);
  for (let i = 0; i < n + 2; i++) {
    const at = now + 0.02 + Math.random() * (0.15 + n * 0.05);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(700 + Math.random() * 900, at);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.setValueAtTime(0.09, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
    osc.connect(gain).connect(dest);
    osc.start(at);
    osc.stop(at + 0.08);
  }
  return true;
}

/** Something hitting a hot wok: a crackling hiss that settles. */
export function playSizzle(): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const fry = ctx.createBufferSource();
  fry.buffer = noiseBuffer(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 3200;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.12, now + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.03, now + 0.5);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
  fry.connect(hp).connect(gain).connect(dest);
  fry.start(now, Math.random() * 0.5);
  fry.stop(now + 1.35);
  // a few pops of fat
  for (let i = 0; i < 5; i++) {
    const at = now + 0.05 + Math.random() * 0.8;
    const pop = ctx.createOscillator();
    const g = ctx.createGain();
    pop.type = "square";
    pop.frequency.setValueAtTime(1800 + Math.random() * 1500, at);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.setValueAtTime(0.03, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.015);
    pop.connect(g).connect(dest);
    pop.start(at);
    pop.stop(at + 0.02);
  }
  return true;
}

/** A knife on a board: a sharp knock with a woody body. */
export function playChop(): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  burst(ctx, dest, "bandpass", 2600, 0.18, 0.04);
  const body = ctx.createOscillator();
  const gain = ctx.createGain();
  body.type = "triangle";
  body.frequency.setValueAtTime(320, now);
  body.frequency.exponentialRampToValueAtTime(140, now + 0.06);
  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
  body.connect(gain).connect(dest);
  body.start(now);
  body.stop(now + 0.09);
  return true;
}

/** A gong for the result: a low inharmonic bloom that rings out. */
export function playGong(): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  for (const [f, level, decay] of [
    [98, 0.2, 4],
    [146.8, 0.1, 3],
    [207.5, 0.07, 2.4],
    [311, 0.04, 1.6],
  ] as const) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f * 1.01, now);
    osc.frequency.exponentialRampToValueAtTime(f, now + 0.6);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(level, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);
    osc.connect(gain).connect(dest);
    osc.start(now);
    osc.stop(now + decay + 0.05);
  }
  return true;
}

/** A horror stinger: a sharp dissonant string stab over a low thud. */
export function playStinger(): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  for (const f of [466.2, 493.9, 698.5]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.linearRampToValueAtTime(f * 0.97, now + 0.9);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1);
    osc.connect(gain).connect(dest);
    osc.start(now);
    osc.stop(now + 1.05);
  }
  const thud = ctx.createOscillator();
  const g = ctx.createGain();
  thud.type = "sine";
  thud.frequency.setValueAtTime(90, now);
  thud.frequency.exponentialRampToValueAtTime(40, now + 0.3);
  g.gain.setValueAtTime(0.3, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
  thud.connect(g).connect(dest);
  thud.start(now);
  thud.stop(now + 0.42);
  return true;
}

/** An old door's creak: a slow, rough glide of a resonant squeal. */
export function playCreak(): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const band = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(70, now);
  osc.frequency.linearRampToValueAtTime(120, now + 0.7);
  band.type = "bandpass";
  band.Q.value = 9;
  band.frequency.setValueAtTime(900, now);
  band.frequency.linearRampToValueAtTime(1400, now + 0.7);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.08, now + 0.1);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
  osc.connect(band).connect(gain).connect(dest);
  osc.start(now);
  osc.stop(now + 0.82);
  return true;
}

/** A light gun's shot: a bright square blip diving down in pitch. */
export function playZap(): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "square";
  osc.frequency.setValueAtTime(2200, now);
  osc.frequency.exponentialRampToValueAtTime(320, now + 0.14);
  gain.gain.setValueAtTime(0.07, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
  osc.connect(gain).connect(dest);
  osc.start(now);
  osc.stop(now + 0.17);
  return true;
}

/** A target lit up: a two-note bell, higher for a better target (`level`
 * 1..3). */
export function playChime(level: number): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const base = 880 * Math.pow(1.26, Math.min(3, Math.max(1, level)) - 1);
  [base, base * 1.5].forEach((f, i) => {
    const at = now + i * 0.07;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f, at);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.09, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
    osc.connect(gain).connect(dest);
    osc.start(at);
    osc.stop(at + 0.52);
  });
  return true;
}

/** A water pistol's squirt: a short hiss that bends up as the jet leaves. */
export function playSquirt(): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const jet = ctx.createBufferSource();
  jet.buffer = noiseBuffer(ctx);
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 3;
  band.frequency.setValueAtTime(1800, now);
  band.frequency.exponentialRampToValueAtTime(3600, now + 0.14);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
  jet.connect(band).connect(gain).connect(dest);
  jet.start(now, Math.random() * 1.5);
  jet.stop(now + 0.22);
  return true;
}

/**
 * Something hitting water: a bright slap, then a hiss of falling drops. `size`
 * (0..2) scales it: a ball's plop at 0.3, a neat dive entry at 0.6, a belly
 * flop at 2.
 */
export function playSplash(size: number): boolean {
  const out = sfx();
  if (!out) return false;
  // the recording, once it has loaded: bigger splashes lower and louder
  if (
    playCachedSound(
      "splash",
      Math.min(1, 0.35 + size * 0.4),
      1.15 - Math.min(2, Math.max(0.1, size)) * 0.2,
    )
  )
    return true;
  const { ctx, dest } = out;
  const k = Math.min(2, Math.max(0.1, size));
  const now = ctx.currentTime;
  // the slap: a short low-mid noise burst
  burst(ctx, dest, "lowpass", 900 + k * 500, 0.12 + k * 0.1, 0.12 + k * 0.05);
  // the drops: highpassed noise that swells a touch and falls away
  const drops = ctx.createBufferSource();
  drops.buffer = noiseBuffer(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 2400;
  const gain = ctx.createGain();
  const tail = 0.35 + k * 0.45;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.05 + k * 0.05, now + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + tail);
  drops.connect(hp).connect(gain).connect(dest);
  drops.start(now, Math.random() * 1.2);
  drops.stop(now + tail + 0.02);
  return true;
}

/** A ball struck by hand or forearm: a soft low thump with a slap on top;
 * `level` (0..1) is how hard. */
export function playThump(level: number): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const k = Math.min(1, Math.max(0.2, level));
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(170, now);
  osc.frequency.exponentialRampToValueAtTime(70, now + 0.12);
  gain.gain.setValueAtTime(0.32 * k, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
  osc.connect(gain).connect(dest);
  osc.start(now);
  osc.stop(now + 0.18);
  burst(ctx, dest, "bandpass", 1600, 0.12 * k, 0.05);
  return true;
}

/**
 * A small crowd cheering: a swell of filtered noise (the roar) under a few
 * rising "woo"s. `level` (0..1) scales how big the crowd sounds.
 */
export function playCheer(level: number): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const k = Math.min(1, Math.max(0.2, level));
  const now = ctx.currentTime;
  const roar = ctx.createBufferSource();
  roar.buffer = noiseBuffer(ctx);
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 1100;
  band.Q.value = 0.6;
  const swell = ctx.createGain();
  swell.gain.setValueAtTime(0.0001, now);
  swell.gain.exponentialRampToValueAtTime(0.16 * k, now + 0.25);
  swell.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
  roar.connect(band).connect(swell).connect(dest);
  roar.start(now, Math.random() * 0.4);
  roar.stop(now + 1.65);
  for (let i = 0; i < 2 + Math.round(k * 3); i++) {
    const at = now + 0.05 + Math.random() * 0.5;
    const from = 380 + Math.random() * 260;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(from * 1.6, at + 0.35);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.04 * k, at + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
    osc.connect(gain).connect(dest);
    osc.start(at);
    osc.stop(at + 0.55);
  }
  return true;
}

/** How each bed is built: filtered looping noise, slowly swelling, plus
 * an optional low drone. */
const BEDS: Record<
  Ambience,
  {
    type: BiquadFilterType;
    frequency: number;
    level: number;
    /** Swell rate (Hz) and depth (0..1) of the noise's level. */
    swell: [number, number];
    drone?: number;
  }
> = {
  city: { type: "lowpass", frequency: 380, level: 0.08, swell: [0.07, 0.3] },
  beach: { type: "lowpass", frequency: 900, level: 0.12, swell: [0.11, 0.85] },
  aquarium: {
    type: "lowpass",
    frequency: 260,
    level: 0.1,
    swell: [0.05, 0.4],
    drone: 55,
  },
  rink: { type: "highpass", frequency: 2500, level: 0.025, swell: [0.04, 0.4] },
  haunted: {
    type: "bandpass",
    frequency: 520,
    level: 0.07,
    swell: [0.09, 0.9],
    drone: 41,
  },
};

/**
 * Starts a looping ambience bed; returns a function that fades it out.
 * Returns a no-op when audio is unavailable or not yet unlocked.
 */
export function startAmbience(kind: Ambience): () => void {
  const out = sfx();
  if (!out) return () => {};
  try {
    const { ctx, dest } = out;
    const bed = BEDS[kind];
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(bed.level, now + 1.5);
    master.connect(dest);

    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = bed.type;
    filter.frequency.setValueAtTime(bed.frequency, now);
    const swell = ctx.createGain();
    swell.gain.setValueAtTime(1 - bed.swell[1] / 2, now);
    const lfo = ctx.createOscillator();
    lfo.frequency.setValueAtTime(bed.swell[0], now);
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(bed.swell[1] / 2, now);
    lfo.connect(depth).connect(swell.gain);
    source.connect(filter).connect(swell).connect(master);
    source.start(now);
    lfo.start(now);
    const nodes: AudioScheduledSourceNode[] = [source, lfo];

    if (bed.drone) {
      const drone = ctx.createOscillator();
      drone.type = "sine";
      drone.frequency.setValueAtTime(bed.drone, now);
      const level = ctx.createGain();
      level.gain.setValueAtTime(0.5, now);
      drone.connect(level).connect(master);
      drone.start(now);
      nodes.push(drone);
    }

    return () => {
      try {
        const end = ctx.currentTime;
        master.gain.cancelScheduledValues(end);
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), end);
        master.gain.exponentialRampToValueAtTime(0.0001, end + 0.8);
        for (const n of nodes) n.stop(end + 0.85);
      } catch {
        // already stopped
      }
    };
  } catch {
    return () => {};
  }
}

/** Resumes the shared audio context; browsers allow it only in a gesture. */
export function unlockAudio(): void {
  try {
    const ctx = getSharedAudioBus().getContext();
    if (ctx && ctx.state === "suspended") void ctx.resume().catch(() => {});
  } catch {
    // no audio here
  }
}

/** A car door shutting: a dull low thunk with a short latch click after it. */
export function playDoorThunk(): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(120, now);
  osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
  gain.gain.setValueAtTime(0.4, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
  osc.connect(gain).connect(dest);
  osc.start(now);
  osc.stop(now + 0.22);
  burst(ctx, dest, "lowpass", 700, 0.16, 0.08);
  burst(ctx, dest, "bandpass", 2600, 0.05, 0.03);
  return true;
}

/** A soda can dropping in a vending machine's tray: a hollow thunk, a rattle
 * of tin and a short ring as it settles. */
export function playCanDrop(): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const thunk = ctx.createOscillator();
  const gain = ctx.createGain();
  thunk.type = "sine";
  thunk.frequency.setValueAtTime(190, now);
  thunk.frequency.exponentialRampToValueAtTime(70, now + 0.12);
  gain.gain.setValueAtTime(0.3, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
  thunk.connect(gain).connect(dest);
  thunk.start(now);
  thunk.stop(now + 0.2);
  burst(ctx, dest, "bandpass", 3200, 0.07, 0.05);
  // the can settles: a little tin ring
  const ring = ctx.createOscillator();
  const ringGain = ctx.createGain();
  ring.type = "triangle";
  ring.frequency.setValueAtTime(1480, now + 0.12);
  ringGain.gain.setValueAtTime(0.0001, now);
  ringGain.gain.setValueAtTime(0.05, now + 0.12);
  ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
  ring.connect(ringGain).connect(dest);
  ring.start(now + 0.12);
  ring.stop(now + 0.32);
  return true;
}

/**
 * A soft engine hum for a ride: two low saws a hair apart through a lowpass,
 * faded in and out. Returns a function that fades it out and stops it (a
 * no-op when there is no audio).
 */
export function startEngineHum(): () => void {
  const out = sfx();
  if (!out) return () => undefined;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(260, now);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.05, now + 0.6);
  filter.connect(gain).connect(dest);
  const oscs = [54, 55.5].map((hz) => {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(hz, now);
    osc.connect(filter);
    osc.start(now);
    return osc;
  });
  return () => {
    const end = ctx.currentTime;
    gain.gain.cancelScheduledValues(end);
    gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), end);
    gain.gain.exponentialRampToValueAtTime(0.0001, end + 0.4);
    for (const osc of oscs) osc.stop(end + 0.45);
  };
}

/** A looping sound the caller fades by distance every frame. */
export type DistantLoop = {
  /** Loudness 0..1 (eased, so per-frame calls don't click). */
  level: (v: number) => void;
  stop: () => void;
};

/** Wires `sources` through a loudness gain to the SFX bus and starts them;
 * `peak` is the gain at level 1. */
function distantLoop(
  ctx: AudioContext,
  dest: AudioNode,
  input: AudioNode,
  sources: AudioScheduledSourceNode[],
  peak: number,
): DistantLoop {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, ctx.currentTime);
  input.connect(gain).connect(dest);
  for (const s of sources) s.start();
  return {
    level: (v) =>
      gain.gain.setTargetAtTime(
        Math.max(0, Math.min(1, v)) * peak,
        ctx.currentTime,
        0.12,
      ),
    stop: () => {
      const end = ctx.currentTime;
      gain.gain.cancelScheduledValues(end);
      gain.gain.setTargetAtTime(0, end, 0.08);
      for (const s of sources) s.stop(end + 0.5);
    },
  };
}

/** A bank's alarm bell: a hard ring chopped sixteen times a second; null
 * while audio is locked or missing (try again later). */
export function startAlarmBell(): DistantLoop | null {
  const out = sfx();
  if (!out) return null;
  const { ctx, dest } = out;
  const ring = ctx.createOscillator();
  ring.type = "square";
  ring.frequency.value = 1180;
  const overtone = ctx.createOscillator();
  overtone.type = "triangle";
  overtone.frequency.value = 2950;
  // the striker: a square LFO swinging the bell's gain between 0 and 1
  const bell = ctx.createGain();
  bell.gain.value = 0.5;
  const striker = ctx.createOscillator();
  striker.type = "square";
  striker.frequency.value = 16;
  const depth = ctx.createGain();
  depth.gain.value = 0.5;
  striker.connect(depth).connect(bell.gain);
  const tone = ctx.createBiquadFilter();
  tone.type = "bandpass";
  tone.frequency.value = 1800;
  tone.Q.value = 0.7;
  ring.connect(bell);
  overtone.connect(bell);
  bell.connect(tone);
  return distantLoop(ctx, dest, tone, [ring, overtone, striker], 0.07);
}

/** Police sirens: two wailing tones a little apart, rising and falling;
 * null while audio is locked or missing. */
export function startSiren(): DistantLoop | null {
  const out = sfx();
  if (!out) return null;
  const { ctx, dest } = out;
  const mix = ctx.createBiquadFilter();
  mix.type = "lowpass";
  mix.frequency.value = 2600;
  const sources: AudioScheduledSourceNode[] = [];
  for (const [base, rate] of [
    [820, 0.32],
    [870, 0.27],
  ]) {
    const voice = ctx.createOscillator();
    voice.type = "sawtooth";
    voice.frequency.value = base;
    // the wail: a slow sine sweeping the pitch up and down
    const wail = ctx.createOscillator();
    wail.frequency.value = rate;
    const sweep = ctx.createGain();
    sweep.gain.value = 380;
    wail.connect(sweep).connect(voice.frequency);
    voice.connect(mix);
    sources.push(voice, wail);
  }
  return distantLoop(ctx, dest, mix, sources, 0.05);
}

/** A looping procedural rain and storm wind bed with smooth level updates. */
export type RainLoop = {
  setLevel: (rain: number, storm: number, sheltered?: boolean) => void;
  stop: () => void;
};

/**
 * Synthesizes steady rain patter (bandpass/highpass noise) layered with a
 * swelling low wind bed that deepens during thunderstorms. Returns null while
 * audio is locked or unavailable.
 */
export function startRainLoop(): RainLoop | null {
  const out = sfx();
  if (!out) return null;
  try {
    const { ctx, dest } = out;
    const now = ctx.currentTime;
    const buf = noiseBuffer(ctx);

    const hissSource = ctx.createBufferSource();
    hissSource.buffer = buf;
    hissSource.loop = true;
    const hissHp = ctx.createBiquadFilter();
    hissHp.type = "highpass";
    hissHp.frequency.setValueAtTime(1100, now);
    const hissLp = ctx.createBiquadFilter();
    hissLp.type = "lowpass";
    hissLp.frequency.setValueAtTime(2100, now);
    const hissGain = ctx.createGain();
    hissGain.gain.setValueAtTime(0, now);
    hissSource.connect(hissHp).connect(hissLp).connect(hissGain).connect(dest);

    const windSource = ctx.createBufferSource();
    windSource.buffer = buf;
    windSource.loop = true;
    const windLp = ctx.createBiquadFilter();
    windLp.type = "lowpass";
    windLp.frequency.setValueAtTime(240, now);
    const windSwell = ctx.createGain();
    windSwell.gain.setValueAtTime(0.75, now);
    const windLfo = ctx.createOscillator();
    windLfo.frequency.setValueAtTime(0.14, now);
    const windDepth = ctx.createGain();
    windDepth.gain.setValueAtTime(0.25, now);
    windLfo.connect(windDepth).connect(windSwell.gain);
    const windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0, now);
    windSource
      .connect(windLp)
      .connect(windSwell)
      .connect(windGain)
      .connect(dest);

    const sources: AudioScheduledSourceNode[] = [
      hissSource,
      windSource,
      windLfo,
    ];
    for (const s of sources) s.start(now);

    return {
      setLevel: (rain, storm, sheltered = false) => {
        const lv = rainAudioLevels(rain, storm, sheltered);
        const t = ctx.currentTime;
        hissGain.gain.setTargetAtTime(lv.hiss, t, 0.25);
        hissLp.frequency.setTargetAtTime(lv.hissFreq, t, 0.25);
        windGain.gain.setTargetAtTime(lv.wind, t, 0.35);
        windLp.frequency.setTargetAtTime(lv.windFreq, t, 0.35);
      },
      stop: () => {
        try {
          const end = ctx.currentTime;
          hissGain.gain.cancelScheduledValues(end);
          windGain.gain.cancelScheduledValues(end);
          hissGain.gain.setTargetAtTime(0, end, 0.12);
          windGain.gain.setTargetAtTime(0, end, 0.12);
          for (const s of sources) s.stop(end + 0.5);
        } catch {
          // already stopped
        }
      },
    };
  } catch {
    return null;
  }
}

/**
 * A rolling thunderstorm clap: optional crisp crack for close strikes, a
 * sweeping lowpass noise roar with staggered echoes, and a low sub thump.
 */
export function playThunder(strength = 1): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const s = Math.max(0.2, Math.min(1, strength));
  const length = 2.0 + s * 1.4;

  // close strikes open with a brief sharp snap
  if (s > 0.7) {
    burst(ctx, dest, "bandpass", 920 + 280 * s, 0.14 * s, 0.26, 0, 0.8);
  }

  // main rolling roar sweeping down from mid-lows into deep rumble
  const body = ctx.createBufferSource();
  body.buffer = noiseBuffer(ctx);
  // noiseBuffer is 2 s; loop so the full 2.2-3.4 s envelope stays populated
  body.loop = true;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(190 + 180 * s, now);
  lp.frequency.exponentialRampToValueAtTime(62, now + length);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.24 * s, now + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
  body.connect(lp).connect(gain).connect(dest);
  body.start(now, Math.random() * 0.5);
  body.stop(now + length + 0.05);

  // secondary echo bumps across the skyline
  burst(
    ctx,
    dest,
    "lowpass",
    150,
    0.12 * s,
    0.9,
    0.35 + Math.random() * 0.25,
    0.7,
  );
  burst(
    ctx,
    dest,
    "lowpass",
    120,
    0.09 * s,
    1.1,
    0.85 + Math.random() * 0.35,
    0.7,
  );

  // sub-bass weight for headphones and speakers
  tone(ctx, dest, 64 + 14 * s, 32, 0.1 * s, 0.9 + 0.4 * s);
  return true;
}
