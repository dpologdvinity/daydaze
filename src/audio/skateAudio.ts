// Pure state and mix rules for skatepark rolling, wheel spin, and landing
// audio. Callers pass frame state from Skatepark.tsx or PlayerController.tsx
// and apply the returned loop level/rate and one-shot cues through soundFiles.ts.

import { AIR, PASS, type Grade } from "../game/minigames/skate.ts";

export type SkateRollMix = {
  /** Target gain for the looped `skate-roll` recording (0 stops it). */
  level: number;
  /** Playback rate for `skate-roll` (scales pitch and texture with speed). */
  rate: number;
};

export type SkateAudioState = {
  /** Whether the rider was in the air on the previous sampled frame. */
  airborne: boolean;
  /** Whether the rider was actively riding on the previous sampled frame. */
  riding: boolean;
  /** Last lip index that played a landing cue this run. */
  landedLip: number | null;
  /** Last lip index that played a wheel-spin launch cue this run. */
  launchedLip: number | null;
};

export type SkateAudioCue =
  { kind: "land"; gain: number } | { kind: "wheels"; gain: number };

export type SkateAudioFrame = {
  roll: SkateRollMix;
  cues: SkateAudioCue[];
};

const clamp01 = (x: number) =>
  Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;

/** Initial state before a run begins or after leaving the skatepark. */
export function newSkateAudioState(): SkateAudioState {
  return {
    airborne: false,
    riding: false,
    landedLip: null,
    launchedLip: null,
  };
}

/** Normalized rolling speed (0..1) along the half-pipe at run time `t`.
 * Returns 0 when airborne or at the lips; peaks at 1 in the flat bottom. */
export function pipeSpeedAt(t: number): number {
  if (!Number.isFinite(t) || t < 0) return 0;
  const cycle = PASS + AIR;
  const into = t - Math.floor(t / cycle) * cycle;
  if (into >= PASS) return 0;
  return Math.sin((into / PASS) * Math.PI);
}

/** Maps normalized rolling speed (0..1) to the `skate-roll` loop mix. */
export function skateRollMix(speed: number): SkateRollMix {
  const s = clamp01(speed);
  if (s <= 0.02) return { level: 0, rate: 0.78 };
  return {
    level: 0.08 + 0.34 * s,
    rate: 0.78 + 0.44 * s,
  };
}

/** Landing volume by trick grade; plain air landings still play softly. */
export function landingGain(grade: Grade | null): number {
  if (grade === "bail") return 0.9;
  if (grade === "perfect") return 0.85;
  if (grade === "good") return 0.7;
  return 0.55;
}

/** Advance skatepark run audio for one frame. Mutates `state` in place to
 * avoid per-frame allocations inside `useFrame`. */
export function stepSkateAudio(
  state: SkateAudioState,
  input: {
    riding: boolean;
    airborne: boolean;
    speed: number;
    lip: number;
    grade: Grade | null;
    trickOnLip: boolean;
  },
): SkateAudioFrame {
  const cues: SkateAudioCue[] = [];
  if (!input.riding) {
    state.riding = false;
    state.airborne = false;
    state.landedLip = null;
    state.launchedLip = null;
    return { roll: { level: 0, rate: 0.78 }, cues };
  }

  // Starting a fresh run clears lip latches so lip 0 plays normally.
  if (!state.riding) {
    state.riding = true;
    state.airborne = input.airborne;
    state.landedLip = null;
    state.launchedLip = null;
  }

  // Launch off the lip: wheels spin up into the air.
  if (!state.airborne && input.airborne && state.launchedLip !== input.lip) {
    state.launchedLip = input.lip;
    cues.push({ kind: "wheels", gain: input.trickOnLip ? 0.5 : 0.3 });
  }

  // Touchdown back on the ramp: pop/land impact scaled by trick grade.
  if (state.airborne && !input.airborne && state.landedLip !== input.lip - 1) {
    state.landedLip = input.lip - 1;
    cues.push({
      kind: "land",
      gain: landingGain(input.trickOnLip ? input.grade : null),
    });
  }

  state.airborne = input.airborne;

  // Silence the rolling loop while airborne or immediately on a bail.
  const bailed = input.grade === "bail" && input.trickOnLip;
  const roll =
    input.airborne || bailed
      ? { level: 0, rate: 0.78 }
      : skateRollMix(input.speed);
  return { roll, cues };
}

/** Silence output and clear state when leaving the skatepark. */
export function resetSkateAudio(state: SkateAudioState): SkateRollMix {
  state.riding = false;
  state.airborne = false;
  state.landedLip = null;
  state.launchedLip = null;
  return { level: 0, rate: 0.78 };
}
