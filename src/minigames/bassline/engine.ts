/**
 * Bassline rhythm rules, ported from Club Lion's DJ Beat Drop. Pure
 * TypeScript: no DOM, no audio, so every rule is testable in Node. The view
 * (`Bassline.tsx`) feeds it key presses and clock times and keeps the results.
 */

/** A lane index, left to right on screen. */

export type Lane = 0 | 1 | 2 | 3;
/** Every lane in order. */
export const LANES: readonly Lane[] = [0, 1, 2, 3];
/** Notes in a set: one per beat. */
export const DJ_BEAT_COUNT = 32;
/** Best possible score for 32 notes: ten perfects at 1x, ten at 2x, ten at
 * 3x and the last two at 4x, i.e. 100 * (10 + 20 + 30 + 8). */
export const DJ_MAX_SCORE = 6800;
/** Letter key per lane (lane 0 is D). */
export const LANE_KEYS = ["D", "F", "J", "K"] as const;
/** Arrow key per lane: left, down, up, right for lanes 0-3. */
export const LANE_ARROW_KEYS = [
  "ArrowLeft",
  "ArrowDown",
  "ArrowUp",
  "ArrowRight",
] as const;

/** How a press scored; a note never pressed is a `miss` too. */
export type Judgment = "perfect" | "great" | "good" | "miss";

/** Half-width in ms of each timing window around a note's target (before
 * the assist widening in `judgeWithin`). Anything beyond `good` is a miss. */
export const JUDGMENT_WINDOW_MS: Record<Exclude<Judgment, "miss">, number> = {
  perfect: 45,
  great: 90,
  good: 140,
};

/** Display text for each judgment. */
export const JUDGMENT_LABEL: Record<Judgment, string> = {
  perfect: "Perfect",
  great: "Great",
  good: "Good",
  miss: "Miss",
};

/** Points per judgment before the combo multiplier. */
export const JUDGMENT_BASE_POINTS: Record<Judgment, number> = {
  perfect: 100,
  great: 70,
  good: 40,
  miss: 0,
};

/** The top combo multiplier (reached at a 30-hit streak). */
export const MAX_COMBO_MULTIPLIER = 4;

/** One multiplier tier per 10 unbroken hits, capped at 4x. */
export function comboMultiplier(combo: number): number {
  if (!Number.isSafeInteger(combo) || combo < 0) return 1;
  return Math.min(MAX_COMBO_MULTIPLIER, 1 + Math.floor(combo / 10));
}

/**
 * Classifies a hit by how far off (ms) the press landed from the note's
 * target time. Negative and positive offsets are equally forgiving.
 */
export function judge(offsetMs: number): Judgment {
  return judgeWithin(offsetMs, 0);
}

/** Judges a hit with wider timing windows, preserving the maximum score.
 * `assist` is 0 to 1 (clamped; non-finite counts as 0) and widens every
 * window by up to 25% (so Good reaches 175 ms). */
export function judgeWithin(offsetMs: number, assist: number): Judgment {
  const abs = Math.abs(offsetMs);
  const scale =
    1 + Math.max(0, Math.min(1, Number.isFinite(assist) ? assist : 0)) * 0.25;
  if (abs <= JUDGMENT_WINDOW_MS.perfect * scale) return "perfect";
  if (abs <= JUDGMENT_WINDOW_MS.great * scale) return "great";
  if (abs <= JUDGMENT_WINDOW_MS.good * scale) return "good";
  return "miss";
}

/** Points earned for one note hit, scaled by the combo multiplier in effect. */
export function pointsFor(judgment: Judgment, comboBeforeHit: number): number {
  return JUDGMENT_BASE_POINTS[judgment] * comboMultiplier(comboBeforeHit);
}

/** Combo streak continues on any non-miss hit and resets to zero on a miss. */
export function nextCombo(judgment: Judgment, comboBeforeHit: number): number {
  return judgment === "miss" ? 0 : comboBeforeHit + 1;
}

/** 1 coin per 20 score, rounded down (at most 340 for a perfect set), so
 * runs with big combos pay out more. Currently unused by the view, which
 * pays by grade; kept with its tests. */
export function coinsForScore(score: number): number {
  if (!Number.isSafeInteger(score) || score < 0) return 0;
  return Math.floor(score / 20);
}

/** One falling note: a unique `id`, its `lane` and the song time in ms at
 * which it should be hit. */
export type BeatNote = {
  id: number;
  lane: Lane;
  timeMs: number;
};

/**
 * Deterministic note chart: one note per lane every beat, lanes chosen by a
 * fixed pattern (lanes 0, 2, 1, 3 repeating) so charts are reproducible and
 * testable without randomness. Note `i` lands at `(i + 1)` beats, so the
 * first note arrives one beat after the set starts. `bpm` must be positive
 * and finite (it is not checked); returns [] for a bad `beatCount`.
 */
export function generateChart(beatCount: number, bpm = 120): BeatNote[] {
  if (!Number.isSafeInteger(beatCount) || beatCount <= 0) return [];
  const msPerBeat = 60000 / bpm;
  const pattern: Lane[] = [0, 2, 1, 3];
  return Array.from({ length: beatCount }, (_, index) => ({
    id: index,
    lane: pattern[index % pattern.length],
    timeMs: (index + 1) * msPerBeat,
  }));
}

/** Finds the closest unhit note in a lane within the widest (Good) window,
 * widened by `assist` as in `judgeWithin`. Ties go to the earlier note in
 * `notes`. Returns null when nothing is in reach. */
export function findHittableNote(
  notes: BeatNote[],
  lane: Lane,
  hitNoteIds: ReadonlySet<number>,
  nowMs: number,
  assist = 0,
): BeatNote | null {
  const window =
    JUDGMENT_WINDOW_MS.good *
    (1 + Math.max(0, Math.min(1, Number.isFinite(assist) ? assist : 0)) * 0.25);
  let best: BeatNote | null = null;
  let bestAbsOffset = Infinity;
  for (const note of notes) {
    if (note.lane !== lane || hitNoteIds.has(note.id)) continue;
    const absOffset = Math.abs(nowMs - note.timeMs);
    if (absOffset <= window && absOffset < bestAbsOffset) {
      best = note;
      bestAbsOffset = absOffset;
    }
  }
  return best;
}

/** Lane for a D F J K or arrow key press (any case), or null for other keys. */
export function laneForKey(key: string): Lane | null {
  const upper = key.toUpperCase();
  const index = LANES.findIndex(
    (lane) => LANE_KEYS[lane] === upper || LANE_ARROW_KEYS[lane] === key,
  );
  return index < 0 ? null : LANES[index];
}

/** Running totals from a judgment list: `combo` is the streak at the end. */
export type Tally = { score: number; combo: number; peakStreak: number };

/** Replays judgments in the order they happened into score and streaks. */
export function tally(judgments: readonly Judgment[]): Tally {
  let score = 0;
  let combo = 0;
  let peakStreak = 0;
  for (const judgment of judgments) {
    score += pointsFor(judgment, combo);
    combo = nextCombo(judgment, combo);
    peakStreak = Math.max(peakStreak, combo);
  }
  return { score, combo, peakStreak };
}

/** Letter grade for a set, best to worst. */
export type Grade = "S" | "A" | "B" | "C";

/** What a finished set reports to the caller on close. */
export type Result = {
  score: number;
  peakStreak: number;
  /** Whole percent, 0 to 100: base points earned over a perfect run's. */
  accuracy: number;
  grade: Grade;
};

/** Grade thresholds on whole-percent accuracy. */
export function gradeFor(accuracy: number): Grade {
  if (accuracy >= 95) return "S";
  if (accuracy >= 85) return "A";
  if (accuracy >= 70) return "B";
  return "C";
}

/** Final result of a set; notes never judged count as misses. */
export function resultFor(
  judgments: readonly Judgment[],
  noteCount: number,
): Result {
  const { score, peakStreak } = tally(judgments);
  const earned = judgments.reduce(
    (sum, judgment) => sum + JUDGMENT_BASE_POINTS[judgment],
    0,
  );
  const possible =
    Math.max(noteCount, judgments.length) * JUDGMENT_BASE_POINTS.perfect;
  const accuracy = possible > 0 ? Math.round((earned / possible) * 100) : 0;
  return { score, peakStreak, accuracy, grade: gradeFor(accuracy) };
}
