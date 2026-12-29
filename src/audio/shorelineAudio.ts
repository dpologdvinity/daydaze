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
  id: OneShotId;
  gain: number;
  rate: number;
  /** Optional synthesized splash size if the clip is not yet decoded. */
  fallbackSplash?: number;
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
  switch (transition) {
    case "enter-wade":
      return {
        id: "waterpark-splash",
        gain: 0.38,
        rate: 1.08,
        fallbackSplash: 0.35,
      };
    case "enter-swim":
      return {
        id: "shoreline-entry",
        gain: 0.62,
        rate: 0.96,
        fallbackSplash: 0.75,
      };
    case "exit-swim":
      return { id: "splash", gain: 0.34, rate: 1.12, fallbackSplash: 0.3 };
    case "exit-wade":
      return { id: "splash", gain: 0.22, rate: 1.22, fallbackSplash: 0.2 };
  }
}

/** Surface cue for moving swim strokes; alternates pitch so strokes vary. */
export function swimStrokeCue(alternate: boolean): ShorelineCue {
  return {
    id: "shoreline-bubbles",
    gain: 0.42,
    rate: alternate ? 1.05 : 0.95,
  };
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

export type ShorelineTracker = {
  /**
   * Advances tracker for one frame. Returns at most one transition cue and/or
   * swim-stroke cue to play; allocates nothing in steady state.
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
  let prevWet: WaterState | null = null;
  let strokeDist = 0;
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
