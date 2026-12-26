// Detects a foot officer pinned against an obstacle so dispatch can re-plan.

/** How long an officer may make almost no progress while seeing the player. */
export const STALL_MS = 2000;
/** Fraction of the intended step below which a step counts as no progress. */
const STALL_PROGRESS = 0.25;

/**
 * Accumulates stalled time. A tick stalls when the officer sees the player,
 * meant to move `step`, and covered under a quarter of it; any real progress,
 * or losing sight, resets the clock.
 */
export function stallTime(
  stalledMs: number,
  dtMs: number,
  step: number,
  moved: number,
  sees: boolean,
): number {
  if (!sees || step <= 0 || moved >= step * STALL_PROGRESS) return 0;
  return stalledMs + dtMs;
}

/** True once the officer has been stalled long enough to be re-dispatched. */
export function isStalled(stalledMs: number): boolean {
  return stalledMs >= STALL_MS;
}
