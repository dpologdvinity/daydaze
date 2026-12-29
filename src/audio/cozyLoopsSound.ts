// Procedural Web Audio synths for the Marina Derby horn and the consignment
// sale chime, kept apart from worldSounds.ts so they stay small and lazy-loadable.

import { sfx } from "./worldSounds.ts";
import { playSoundFile } from "./soundFiles.ts";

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

    // 40 ms attack, hold, then an 80 ms release; 0.0001 is the "silent" floor
    // because exponential ramps cannot reach 0
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.11, start + 0.04);
    env.gain.setValueAtTime(0.11, start + dur - 0.08);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    filter.connect(env).connect(dest);
    // D3 and a ~14-cent-sharp D3: the slow beating between them is the "brass"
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
  // A5 then E6 (a rising fifth); the triangle partial doubles each pitch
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

/** Fresh field recordings for successful garden chores. */
export function playGardenChore(
  move: "farm-plant" | "farm-water" | "farm-harvest",
): boolean {
  if (!sfx()) return false;
  const sound = {
    "farm-plant": "crop-plant",
    "farm-water": "crop-water",
    "farm-harvest": "crop-harvest",
  } as const;
  void playSoundFile(sound[move], 0.65);
  return true;
}
