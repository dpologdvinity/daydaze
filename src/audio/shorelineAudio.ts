// Shoreline entry, exit, wet-sand, and swim-stroke audio helpers.
// Pure state/transition rules live here so PlayerController stays thin and
// every shoreline edge case is tested in Node without Three.js or React.

import type { Surface } from "../game/core/surface.ts";
import type { WaterState } from "../game/venues/water/openWater.ts";
import { playCachedSound } from "./soundFiles.ts";
import type { OneShotId } from "./soundIds.ts";
import { playSplash } from "./worldSounds.ts";

/** Named transition when moving between dry sand, wading, and swimming. */
export type ShorelineTransition =
  "enter-wade" | "enter-swim" | "exit-swim" | "exit-wade";

/** A recorded one-shot cue played through the shared SFX bus. */
export type ShorelineCue = {
  readonly id: OneShotId;
  readonly gain: number;
  readonly rate: number;
  /** Optional synthesized splash size if the clip is not yet decoded. */
  readonly fallbackSplash?: number;
};

/** Pre-allocated cues keyed by transition so `useFrame` never allocates. */
const SHORELINE_CUES: Record<ShorelineTransition, ShorelineCue> = {
  "enter-wade": {
    id: "waterpark-splash",
    gain: 0.38,
    rate: 1.08,
    fallbackSplash: 0.35,
  },
  "enter-swim": {
    id: "shoreline-entry",
    gain: 0.62,
    rate: 0.96,
    fallbackSplash: 0.75,
  },
  "exit-swim": { id: "splash", gain: 0.34, rate: 1.12, fallbackSplash: 0.3 },
  "exit-wade": { id: "splash", gain: 0.22, rate: 1.22, fallbackSplash: 0.2 },
};

/** Pre-allocated swim-stroke cues so alternating pitch allocates nothing. */
const SWIM_STROKE_CUE_PRIMARY: ShorelineCue = {
  id: "shoreline-bubbles",
  gain: 0.42,
  rate: 0.95,
};

/** Same clip at a higher rate (1.05 vs 0.95) so strokes alternate in pitch. */
const SWIM_STROKE_CUE_ALTERNATE: ShorelineCue = {
  id: "shoreline-bubbles",
  gain: 0.42,
  rate: 1.05,
};

/** Distance (meters) between surface swim-stroke bubble cues while moving. */
export const SWIM_STROKE_METRES = 1.45;

/**
 * Classifies a surface water-state change. Returns null on initial observation
 * (`prev === null`) or when the state did not change, so spawns, teleports,
 * and standing still never trigger a splash.
 */
export function shorelineTransition(
  prev: WaterState | null,
  next: WaterState,
): ShorelineTransition | null {
  if (prev === null || prev === next) return null;
  if (next === "swim") return "enter-swim";
  if (prev === "swim") return "exit-swim";
  return next === "wade" ? "enter-wade" : "exit-wade";
}

/** Maps a shoreline transition to its recorded cue on the shared SFX bus. */
export function shorelineCueFor(transition: ShorelineTransition): ShorelineCue {
  return SHORELINE_CUES[transition];
}

/** Surface cue for moving swim strokes; alternates pitch so strokes vary. */
export function swimStrokeCue(alternate: boolean): ShorelineCue {
  return alternate ? SWIM_STROKE_CUE_ALTERNATE : SWIM_STROKE_CUE_PRIMARY;
}

/**
 * Resolves underfoot surface material in a surface-water room (e.g. Open Water).
 * Depth > 0 before the wading threshold (0.12 m) is wet surf-line sand.
 */
export function shorelineSurface(
  depth: number,
  wet: WaterState,
): Surface | null {
  if (wet === "swim") return null;
  if (wet === "wade" || depth > 0) return "puddle";
  return "sand";
}

/** Frame-by-frame shoreline audio state machine (water-state transitions and
 * swim strokes), created per player. */
export type ShorelineTracker = {
  /**
   * Advances tracker for one frame. Returns at most one pre-allocated
   * transition or swim-stroke cue to play; allocates nothing.
   */
  step: (
    wet: WaterState,
    moving: boolean,
    distance: number,
    diving: boolean,
  ) => ShorelineCue | null;
  /** Resets tracked state (on room unmount, teleport, or diving change). */
  reset: () => void;
};

/**
 * Tracks surface-water transitions and swim-stroke travel without allocating
 * per frame inside `useFrame`.
 */
export function createShorelineTracker(): ShorelineTracker {
  // water state last frame; null until the first observation (and after a
  // reset or dive), so the first frame never fires a transition cue
  let prevWet: WaterState | null = null;
  // meters swum since the last stroke cue
  let strokeDist = 0;
  // flips each stroke to alternate the two pitches
  let alternateStroke = false;

  return {
    step(wet, moving, distance, diving) {
      if (diving) {
        prevWet = null;
        strokeDist = 0;
        return null;
      }
      if (prevWet === null) {
        prevWet = wet;
        strokeDist = 0;
        return null;
      }
      const transition = shorelineTransition(prevWet, wet);
      prevWet = wet;
      if (transition !== null) {
        strokeDist = 0;
        return shorelineCueFor(transition);
      }
      if (wet !== "swim" || !moving) {
        if (wet !== "swim") strokeDist = 0;
        return null;
      }
      strokeDist += Math.max(0, distance);
      if (strokeDist >= SWIM_STROKE_METRES) {
        strokeDist = 0;
        const cue = swimStrokeCue(alternateStroke);
        alternateStroke = !alternateStroke;
        return cue;
      }
      return null;
    },
    reset() {
      prevWet = null;
      strokeDist = 0;
    },
  };
}

/**
 * Plays a shoreline cue through the shared SFX bus (respecting mute/volume).
 * Falls back to synthesized splash only for entry/exit transitions when the
 * recording has not finished decoding.
 */
export function playShorelineCue(cue: ShorelineCue): boolean {
  if (playCachedSound(cue.id, cue.gain, cue.rate)) return true;
  if (cue.fallbackSplash !== undefined) return playSplash(cue.fallbackSplash);
  return false;
}
