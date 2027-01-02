// Public cue sequence for the two rotating plaza performances. The occurrence
// is still owned by cityEventAt; all nearby players use the same wall-clock
// cue and can respond independently without a lobby or fabricated crowd.
import type { Vec2 } from "../../core/walk.ts";
import { cityEventAt, distanceTo, type CityEvent } from "./cityEvents.ts";

export type PerformanceKind = "street-performer" | "popup-party";
export const PERFORMANCE_CUES = ["groove", "hip-sway", "two-step"] as const;
export type PerformanceMove = (typeof PERFORMANCE_CUES)[number];
export const PERFORMANCE_HITS = 4;
const CUE_SECONDS = 4;
const PERFORMANCE_RADIUS = 8;

export function performanceKind(kind: string): kind is PerformanceKind {
  return kind === "street-performer" || kind === "popup-party";
}

/** Shared cue phase, keyed by the occurrence and server-synchronized wall time. */
export function performanceCue(
  kind: PerformanceKind,
  slot: number,
  now: number,
) {
  const beat = Math.floor(now / CUE_SECONDS);
  const index =
    (((beat + slot + (kind === "popup-party" ? 1 : 0)) % 3) + 3) % 3;
  const move =
    index === 0
      ? PERFORMANCE_CUES[0]
      : index === 1
        ? PERFORMANCE_CUES[1]
        : PERFORMANCE_CUES[2];
  return { beat, move };
}

export type PerformanceRun = {
  kind: PerformanceKind;
  slot: number;
  hits: number;
  lastBeat: number;
};

/** Resolve the same occurrence and its current distance, including after a claim. */
function reachablePerformance(
  event: CityEvent,
  at: Vec2,
  time: number,
): CityEvent | null {
  const live = cityEventAt(event.kind, time);
  return live !== null &&
    live.slot === event.slot &&
    distanceTo(live, at) <= PERFORMANCE_RADIUS
    ? live
    : null;
}

export function performanceInRange(
  event: CityEvent,
  at: Vec2,
  time: number,
): boolean {
  return reachablePerformance(event, at, time) !== null;
}

/** Leave enough time for a complete four-cue response, including the first cue. */
export function startPerformance(
  event: CityEvent,
  at: Vec2,
  time: number,
): PerformanceRun | null {
  if (!performanceKind(event.kind)) return null;
  const live = reachablePerformance(event, at, time);
  if (!live || live.left < PERFORMANCE_HITS * CUE_SECONDS) return null;
  return {
    kind: event.kind,
    slot: event.slot,
    hits: 0,
    lastBeat: Number.NEGATIVE_INFINITY,
  };
}

/** Each matching cue counts once. Misses are forgiving, and no local score
 * is submitted to progression: the existing attendance path verifies location. */
export function respondToCue(
  run: PerformanceRun,
  move: PerformanceMove,
  now: number,
): PerformanceRun {
  const cue = performanceCue(run.kind, run.slot, now);
  if (
    run.hits >= PERFORMANCE_HITS ||
    cue.beat <= run.lastBeat ||
    move !== cue.move
  )
    return run;
  return { ...run, hits: run.hits + 1, lastBeat: cue.beat };
}

/** Soft localized backing, audible only within the plaza gathering. */
export function performanceGain(distance: number): number {
  return 0.3 * Math.max(0, 1 - distance / 36);
}
