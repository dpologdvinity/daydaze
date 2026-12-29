// Small deterministic cannabis assists for offline adult minigame sessions: a
// 0..1 assist level (from the weed meter) that widens timing windows and slows
// sweeps a little. Pure; the 18+ gate and the online check are the caller's
// inputs to `highAssist`, so minigames stay sober for everyone else.

// Clamps to 0..1; NaN and infinities become 0.
const clamp01 = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

/** The local weed meter's eligible assist; online and under-18 play stay sober. */
export function highAssist(
  level: number,
  adultAllowed: boolean,
  online: boolean,
): number {
  return adultAllowed && !online ? clamp01(level) : 0;
}

/** Widens a timing tolerance (ms) by up to 25 percent at full assist. */
export function timingWindow(baseMs: number, assist: number): number {
  return baseMs * (1 + clamp01(assist) * 0.25);
}

/** Lengthens a sweep's period (ms) by up to 15 percent at full assist. */
export function sweepDuration(baseMs: number, assist: number): number {
  return baseMs * (1 + clamp01(assist) * 0.15);
}
