// Pure state and mix rules for skatepark rolling, wheel spin, and landing
// audio. Callers pass frame state from Skatepark.tsx or PlayerController.tsx
// and apply the returned loop level/rate and one-shot cues through soundFiles.ts.

import { AIR, PASS, type Grade } from "../game/minigames/skate.ts";

/** Roll-loop output, mutated in place each frame so stepping allocates nothing. */
export type SkateRollMix = {
  /** Target gain for the looped `skate-roll` recording (0 stops it). */
  level: number;
  /** Playback rate for `skate-roll` (scales pitch and texture with speed). */
  rate: number;
};

/** A one-shot to play: landing thud or wheel-spin at a launch lip, with gain. */
export type SkateAudioCue =
  { kind: "land"; gain: number } | { kind: "wheels"; gain: number };

/** Per-run state carried between frames; every field is reused, not
 * reallocated (see `cues`/`cueCount`). */
export type SkateAudioState = {
  /** Whether the rider was in the air on the previous sampled frame. */
  airborne: boolean;
  /** Whether the rider was actively riding on the previous sampled frame. */
  riding: boolean;
  /** Last lip index that played a landing cue this run. */
  landedLip: number | null;
  /** Last lip index that played a wheel-spin launch cue this run. */
  launchedLip: number | null;
  /** Whether a trick was recorded for the active `launchedLip`. */
  launchedTrick: boolean;
  /** Trick grade captured for `launchedLip` so touchdown uses the launch lip. */
  launchedGrade: Grade | null;
  /** Reusable roll loop output updated in place each frame. */
  roll: SkateRollMix;
  /** Reusable one-shot cue buffer; read entries `0 .. cueCount - 1`. */
  cues: SkateAudioCue[];
  /** Number of cues written into `cues` on the latest step. */
  cueCount: number;
};

/** Roll-loop playback rate at a standstill (low, slow rumble). */
const IDLE_RATE = 0.78;

/** Clamps to 0..1; NaN and infinities count as 0. */
const clamp01 = (x: number) =>
  Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;

/** Appends a cue to the reusable buffer, recycling an old slot when one
 * exists so a steady state allocates nothing. */
function pushCue(
  state: SkateAudioState,
  kind: SkateAudioCue["kind"],
  gain: number,
): void {
  const idx = state.cueCount;
  const slot = state.cues[idx];
  if (slot) {
    slot.kind = kind;
    slot.gain = gain;
  } else {
    state.cues.push({ kind, gain });
  }
  state.cueCount = idx + 1;
}

/** Initial state before a run begins or after leaving the skatepark. */
export function newSkateAudioState(): SkateAudioState {
  return {
    airborne: false,
    riding: false,
    landedLip: null,
    launchedLip: null,
    launchedTrick: false,
    launchedGrade: null,
    roll: { level: 0, rate: IDLE_RATE },
    cues: [
      { kind: "wheels", gain: 0 },
      { kind: "land", gain: 0 },
    ],
    cueCount: 0,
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

/** Writes the `skate-roll` loop mix for normalized speed (0..1) into `out`:
 * silent at or below 0.02, else level 0.08..0.42 and rate 0.78..1.22. */
export function writeSkateRollMix(
  speed: number,
  out: SkateRollMix,
): SkateRollMix {
  const s = clamp01(speed);
  if (s <= 0.02) {
    out.level = 0;
    out.rate = IDLE_RATE;
    return out;
  }
  out.level = 0.08 + 0.34 * s;
  out.rate = IDLE_RATE + 0.44 * s;
  return out;
}

/** Maps normalized rolling speed (0..1) to the `skate-roll` loop mix. */
export function skateRollMix(speed: number): SkateRollMix {
  return writeSkateRollMix(speed, { level: 0, rate: IDLE_RATE });
}

/** Landing volume by trick grade; plain air landings still play softly. */
export function landingGain(grade: Grade | null): number {
  if (grade === "bail") return 0.9;
  if (grade === "perfect") return 0.85;
  if (grade === "good") return 0.7;
  return 0.55;
}

/** Silence output and clear state when leaving the skatepark. */
export function resetSkateAudio(state: SkateAudioState): SkateRollMix {
  state.riding = false;
  state.airborne = false;
  state.landedLip = null;
  state.launchedLip = null;
  state.launchedTrick = false;
  state.launchedGrade = null;
  state.cueCount = 0;
  state.roll.level = 0;
  state.roll.rate = IDLE_RATE;
  return state.roll;
}

/** Advance skatepark run audio for one frame. Mutates `state`, `state.roll`,
 * and `state.cues` in place so normal frames never allocate inside `useFrame`. */
export function stepSkateAudio(
  state: SkateAudioState,
  riding: boolean,
  airborne: boolean,
  speed: number,
  lip: number,
  grade: Grade | null,
  trickOnLip: boolean,
): SkateAudioState {
  state.cueCount = 0;
  if (!riding) {
    resetSkateAudio(state);
    return state;
  }

  // Starting a fresh run clears lip latches so lip 0 plays normally.
  if (!state.riding) {
    state.riding = true;
    state.airborne = airborne;
    state.landedLip = null;
    state.launchedLip = airborne ? lip : null;
    state.launchedTrick = airborne && trickOnLip;
    state.launchedGrade = airborne && trickOnLip ? grade : null;
  }

  // Launch off the lip: wheels spin up into the air, and capture the lip's
  // trick state before `riderAt` advances `lip` on touchdown.
  if (!state.airborne && airborne && state.launchedLip !== lip) {
    state.launchedLip = lip;
    state.launchedTrick = trickOnLip;
    state.launchedGrade = trickOnLip ? grade : null;
    pushCue(state, "wheels", trickOnLip ? 0.5 : 0.3);
  } else if (airborne && state.launchedLip === lip && trickOnLip) {
    // Late trick presses within the post-launch window update the active air.
    state.launchedTrick = true;
    state.launchedGrade = grade;
  }

  // Touchdown back on the ramp: pop/land impact scaled by the launch trick.
  if (state.airborne && !airborne && state.landedLip !== lip - 1) {
    state.landedLip = lip - 1;
    const landGrade =
      state.launchedLip === lip - 1
        ? state.launchedTrick
          ? state.launchedGrade
          : null
        : trickOnLip
          ? grade
          : null;
    pushCue(state, "land", landingGain(landGrade));
    state.launchedTrick = false;
    state.launchedGrade = null;
  }

  state.airborne = airborne;

  // Silence the rolling loop while airborne or immediately on a bail.
  const bailed = grade === "bail" && trickOnLip;
  if (airborne || bailed) {
    state.roll.level = 0;
    state.roll.rate = IDLE_RATE;
  } else {
    writeSkateRollMix(speed, state.roll);
  }
  return state;
}
