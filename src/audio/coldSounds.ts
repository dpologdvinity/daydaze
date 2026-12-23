// Procedural Web Audio sound effects for colds: sneezing (with optional
// build-up), coughing (mild or severe), and sniffling. Routes through the
// shared audio bus SFX channel so global mute applies, and never throws when
// audio is unavailable.

import { burst, sfx } from "./worldSounds.ts";

function distanceScale(distance: number): number {
  if (!Number.isFinite(distance) || distance <= 0) return 1;
  return Math.max(0, 1 / (1 + distance * 0.4));
}

function voicedPuff(
  ctx: AudioContext,
  dest: AudioNode,
  startHz: number,
  endHz: number,
  level: number,
  seconds: number,
  offset = 0,
): void {
  const now = ctx.currentTime + offset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(startHz, now);
  osc.frequency.exponentialRampToValueAtTime(
    Math.max(60, endHz),
    now + seconds,
  );
  gain.gain.setValueAtTime(level, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(gain).connect(dest);
  osc.start(now);
  osc.stop(now + seconds + 0.02);
}

/** Plays a rising "ah... ah..." breath build-up before a big sneeze. */
export function playSneezeBuildUp(distance = 0): void {
  const audio = sfx();
  if (!audio) return;
  const vol = distanceScale(distance);
  if (vol < 0.05) return;
  const { ctx, dest } = audio;
  burst(ctx, dest, "bandpass", 950, 0.08 * vol, 0.22, 0, 2.4);
  burst(ctx, dest, "bandpass", 1350, 0.12 * vol, 0.24, 0.34, 2.2);
}

/** Plays a layered synthesized sneeze (inhale + nasal/voiced burst + spray tail). */
export function playSneeze(distance = 0): void {
  const audio = sfx();
  if (!audio) return;
  const vol = distanceScale(distance);
  if (vol < 0.05) return;
  const { ctx, dest } = audio;
  // Quick intake of breath before the sneeze.
  burst(ctx, dest, "bandpass", 1450, 0.1 * vol, 0.14, 0, 2.2);
  // Voiced transient (the burst) + nasal burst + wide spray tail.
  voicedPuff(ctx, dest, 620, 260, 0.09 * vol, 0.16, 0.15);
  burst(ctx, dest, "bandpass", 2100, 0.36 * vol, 0.24, 0.15, 1.2);
  burst(ctx, dest, "highpass", 3400, 0.22 * vol, 0.34, 0.17, 0.75);
}

/** Plays a synthesized wet/chesty cough (single for mild, triple hack for severe). */
export function playCough(severe = false, distance = 0): void {
  const audio = sfx();
  if (!audio) return;
  const vol = distanceScale(distance);
  if (vol < 0.05) return;
  const { ctx, dest } = audio;
  const hits = severe ? [0, 0.25, 0.52] : [0];
  const level = (severe ? 0.3 : 0.2) * vol;
  for (let i = 0; i < hits.length; i++) {
    const offset = hits[i];
    const pitch = severe ? 210 - i * 18 : 240;
    voicedPuff(ctx, dest, pitch, pitch * 0.65, level * 0.32, 0.12, offset);
    burst(ctx, dest, "bandpass", severe ? 580 : 720, level, 0.17, offset, 2.1);
    burst(ctx, dest, "bandpass", 1550, level * 0.5, 0.12, offset + 0.02, 1.35);
  }
}

/** Plays a crisp double-beat nasal sniffle. */
export function playSniffle(distance = 0): void {
  const audio = sfx();
  if (!audio) return;
  const vol = distanceScale(distance);
  if (vol < 0.05) return;
  const { ctx, dest } = audio;
  burst(ctx, dest, "bandpass", 2600, 0.08 * vol, 0.1, 0, 3.0);
  burst(ctx, dest, "bandpass", 3100, 0.11 * vol, 0.14, 0.09, 3.4);
}
