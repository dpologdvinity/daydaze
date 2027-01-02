// Pure rhythm safe-cracking engine for venue backroom heists (#253).
// Reuses judgment windows from the Bassline rhythm engine
// (src/minigames/bassline/engine.ts). No DOM, React, three.js, or audio.
import { judgeWithin, type Judgment } from "../../minigames/bassline/engine.ts";

/** Tumbler rings that must lock in cleanly to crack a safe. */
export const TUMBLER_COUNT = 3;
/** Consecutive misses before the silent alarm trips. */
export const MAX_CONSECUTIVE_MISSES = 2;
/** Default beat interval (ms) for each tumbler click. */
export const DEFAULT_TUMBLER_PERIOD_MS = 1200;
/** Bonus coins awarded when every tumbler locks in with a "perfect" hit. */
export const PERFECT_SAFE_BONUS = 50;

/** Current lifecycle state of a safe-cracking attempt. */
export type SafeCrackStatus = "cracking" | "cracked" | "alarm";

/** Immutable snapshot of an in-progress or completed safe-cracking attempt. */
export type SafeCrackState = {
  /** Milliseconds between beat click marks. */
  periodMs: number;
  /** Epoch/monotonic start time (ms) used to measure elapsed beat phase. */
  startedAtMs: number;
  /** Number of tumblers cleanly locked (0..TUMBLER_COUNT). */
  tumbler: number;
  /** Total misses across the attempt. */
  misses: number;
  /** Straight misses since the last clean hit; hitting the cap trips the alarm. */
  consecutiveMisses: number;
  /** Most recent press judgment, or null before the first press. */
  lastJudgment: Judgment | null;
  /** Every press judgment in order. */
  judgments: readonly Judgment[];
  status: SafeCrackStatus;
};

/** Start a fresh safe-cracking attempt at `startedAtMs`. */
export function createSafeCrack(
  startedAtMs: number,
  periodMs = DEFAULT_TUMBLER_PERIOD_MS,
): SafeCrackState {
  return {
    periodMs:
      periodMs > 0 && Number.isFinite(periodMs)
        ? periodMs
        : DEFAULT_TUMBLER_PERIOD_MS,
    startedAtMs,
    tumbler: 0,
    misses: 0,
    consecutiveMisses: 0,
    lastJudgment: null,
    judgments: [],
    status: "cracking",
  };
}

/**
 * Signed timing offset (ms) from `elapsedMs` to the nearest beat click at
 * `(k + 1) * periodMs` (k >= 0). Negative means early; positive means late.
 */
export function nearestBeatOffset(elapsedMs: number, periodMs: number): number {
  if (
    !Number.isFinite(elapsedMs) ||
    !Number.isFinite(periodMs) ||
    periodMs <= 0
  )
    return 0;
  const nearestIndex = Math.max(1, Math.round(elapsedMs / periodMs));
  return elapsedMs - nearestIndex * periodMs;
}

/** Normalized progress [0, 1) inside the current tumbler rotation cycle. */
export function tumblerProgress(state: SafeCrackState, nowMs: number): number {
  if (state.periodMs <= 0 || !Number.isFinite(nowMs)) return 0;
  const elapsed = Math.max(0, nowMs - state.startedAtMs);
  return (elapsed % state.periodMs) / state.periodMs;
}

/** Rotation angle (radians, [0, 2π)) where 0 aligns with the 12-o'clock click notch. */
export function tumblerAngle(elapsedMs: number, periodMs: number): number {
  if (
    !Number.isFinite(elapsedMs) ||
    !Number.isFinite(periodMs) ||
    periodMs <= 0
  )
    return 0;
  const wrapped = ((elapsedMs % periodMs) + periodMs) % periodMs;
  return (wrapped / periodMs) * Math.PI * 2;
}

/**
 * Evaluate a tumbler press at `nowMs` using Bassline's `judgeWithin` windows.
 * Three clean hits crack the lock; two consecutive misses trip the silent alarm.
 */
export function pressTumbler(
  state: SafeCrackState,
  nowMs: number,
  assist = 0,
): { state: SafeCrackState; judgment: Judgment; offsetMs: number } {
  if (state.status !== "cracking") {
    return { state, judgment: "miss", offsetMs: 0 };
  }
  const offsetMs = nearestBeatOffset(nowMs - state.startedAtMs, state.periodMs);
  const judgment = judgeWithin(offsetMs, assist);
  const judgments = [...state.judgments, judgment];

  if (judgment === "miss") {
    const misses = state.misses + 1;
    const consecutiveMisses = state.consecutiveMisses + 1;
    return {
      state: {
        ...state,
        misses,
        consecutiveMisses,
        lastJudgment: judgment,
        judgments,
        status:
          consecutiveMisses >= MAX_CONSECUTIVE_MISSES ? "alarm" : "cracking",
      },
      judgment,
      offsetMs,
    };
  }

  const tumbler = state.tumbler + 1;
  return {
    state: {
      ...state,
      tumbler,
      consecutiveMisses: 0,
      lastJudgment: judgment,
      judgments,
      status: tumbler >= TUMBLER_COUNT ? "cracked" : "cracking",
    },
    judgment,
    offsetMs,
  };
}

/** Coins earned for cracking a safe, with a clean bonus if every hit was perfect. */
export function safeReward(
  baseCoins: number,
  judgments: readonly Judgment[],
): number {
  const allPerfect =
    judgments.length === TUMBLER_COUNT &&
    judgments.every((j) => j === "perfect");
  return baseCoins + (allPerfect ? PERFECT_SAFE_BONUS : 0);
}
