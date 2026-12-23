// Procedural Web Audio synths for the Marina Derby horn, consignment sale
// chime and garden chores.

import { burst, sfx } from "./worldSounds.ts";

/** Marina Derby horn: a warm two-blast brassy foghorn (two detuned sawtooth
 * oscillators through a lowpass filter). Returns false without Web Audio. */
export function playDerbyHorn(): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  for (const [offset, dur] of [
    [0, 0.32],
    [0.42, 0.55],
  ] as const) {
    const start = now + offset;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(650, start);
    filter.Q.setValueAtTime(1.5, start);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.11, start + 0.04);
    env.gain.setValueAtTime(0.11, start + dur - 0.08);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    filter.connect(env).connect(dest);
    for (const freq of [146.83, 148.0]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, start);
      osc.connect(filter);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    }
  }
  return true;
}

/** Consignment sale chime: a bright two-note register bell (sine + triangle
 * harmonic). Returns false without Web Audio. */
export function playSaleChime(): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const now = ctx.currentTime;
  const notes = [880, 1318.51];
  for (let i = 0; i < notes.length; i++) {
    const at = now + i * 0.09;
    const hold = i === notes.length - 1 ? 0.55 : 0.25;
    for (const [type, mult, vol] of [
      ["sine", 1, 0.08],
      ["triangle", 2, 0.03],
    ] as const) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(notes[i] * mult, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(vol, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + hold);
      osc.connect(gain).connect(dest);
      osc.start(at);
      osc.stop(at + hold + 0.02);
    }
  }
  return true;
}

/** Gentle soil movement, a brief stream of water, or snipping and leaf rustle. */
export function playGardenChore(
  move: "farm-plant" | "farm-water" | "farm-harvest",
): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  switch (move) {
    case "farm-plant":
      burst(ctx, dest, "lowpass", 680, 0.12, 0.16);
      burst(ctx, dest, "bandpass", 1500, 0.075, 0.2, 0.08);
      burst(ctx, dest, "lowpass", 900, 0.07, 0.12, 0.24);
      break;
    case "farm-water":
      for (let i = 0; i < 5; i++) {
        burst(ctx, dest, "bandpass", 1700 + i * 220, 0.07, 0.34, i * 0.15, 0.8);
      }
      burst(ctx, dest, "highpass", 2800, 0.035, 0.24, 0.7);
      break;
    case "farm-harvest":
      burst(ctx, dest, "bandpass", 3200, 0.13, 0.045, 0, 1.7);
      burst(ctx, dest, "highpass", 2100, 0.065, 0.26, 0.045);
      burst(ctx, dest, "bandpass", 1300, 0.055, 0.18, 0.18);
      break;
  }
  return true;
}
