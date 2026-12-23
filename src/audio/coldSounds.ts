// Procedural Web Audio sound effects for colds: sneezing, coughing (mild or
// severe), and sniffling. Routes through the shared audio bus SFX channel so
// global mute applies, and never throws when audio is unavailable.

import { burst, sfx } from "./worldSounds.ts";

function distanceScale(distance: number): number {
  if (!Number.isFinite(distance) || distance <= 0) return 1;
  return Math.max(0, 1 / (1 + distance * 0.4));
}

/** Plays a two-stage synthesized sneeze (short inhale + explosive spray). */
export function playSneeze(distance = 0): void {
  const audio = sfx();
  if (!audio) return;
  const vol = distanceScale(distance);
  if (vol < 0.05) return;
  const { ctx, dest } = audio;
  // Quick intake of breath before the sneeze.
  burst(ctx, dest, "bandpass", 1450, 0.08 * vol, 0.14, 0, 2.2);
  // Sharp burst + airy spray tail.
  burst(ctx, dest, "bandpass", 2200, 0.32 * vol, 0.22, 0.16, 1.3);
  burst(ctx, dest, "highpass", 3600, 0.18 * vol, 0.3, 0.18, 0.8);
}

/** Plays a synthesized cough (single soft cough for mild, multi-hack for severe). */
export function playCough(severe = false, distance = 0): void {
  const audio = sfx();
  if (!audio) return;
  const vol = distanceScale(distance);
  if (vol < 0.05) return;
  const { ctx, dest } = audio;
  const hits = severe ? [0, 0.24, 0.5] : [0];
  const level = (severe ? 0.28 : 0.18) * vol;
  for (const offset of hits) {
    burst(ctx, dest, "bandpass", severe ? 620 : 760, level, 0.16, offset, 2.0);
    burst(ctx, dest, "bandpass", 1650, level * 0.45, 0.11, offset + 0.02, 1.4);
  }
}

/** Plays a brief, soft nasal sniffle. */
export function playSniffle(distance = 0): void {
  const audio = sfx();
  if (!audio) return;
  const vol = distanceScale(distance);
  if (vol < 0.05) return;
  const { ctx, dest } = audio;
  burst(ctx, dest, "bandpass", 2800, 0.09 * vol, 0.15, 0, 3.2);
}
