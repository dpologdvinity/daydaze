// Throwback Trivia: ten questions dealt from the bank, four answers each in
// a shuffled order, a clock per question. Pure and deterministic: a game's
// seed fixes its questions and their order. Imported by `Trivia.tsx`, which
// owns the clock and the UI; the bank is `questions.ts`, themes `themes.ts`.

import type { PayGrade } from "../../game/economy/wallet.ts";
import { QUESTIONS } from "./questions.ts";
import type { ThemeId } from "./themes.ts";

/** Questions per round (fewer if a theme's pool were ever smaller). `isFinal`
 * and the "tenth question" copy in `Trivia.tsx` assume this is 10. */
export const ROUND = 10;
/** Seconds to answer each question. */
export const SECONDS = 15;

/** One dealt question: the prompt and its four answers already shuffled. */
export type Card = {
  q: string;
  answers: readonly string[];
  /** Index into `answers` of the right one. */
  right: number;
};

/** A round in progress. Immutable: `answer` returns a new Game. */
export type Game = {
  cards: readonly Card[];
  /** Questions answered so far: your pick (-1 when the clock ran out). */
  picks: readonly number[];
};

/** Cheap deterministic hash of (seed, n) to [0, 1): the classic sin-fract
 * trick. Not statistically strong, and only stable for the seeds used here
 * (integers below 1e9 times 31 plus a small offset). */
function rand(seed: number, n: number): number {
  const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** Fisher-Yates shuffle of a copy, driven by `rand(seed, i)`; same seed, same order. */
function shuffled<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand(seed, i) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A round of one theme (trivia night's), or of the whole bank. Takes the
 * first `ROUND` questions of a shuffled bank, then shuffles each question's
 * answers (the bank lists the right one first, so `right` is its new index). */
export function newGame(seed: number, theme?: ThemeId): Game {
  const bank = theme ? QUESTIONS.filter((q) => q.theme === theme) : QUESTIONS;
  const cards = shuffled(bank, seed)
    .slice(0, ROUND)
    .map((question, k): Card => {
      const order = shuffled([0, 1, 2, 3], seed * 31 + k);
      return {
        q: question.q,
        answers: order.map((i) => question.answers[i]),
        right: order.indexOf(0),
      };
    });
  return { cards, picks: [] };
}

/** The question awaiting an answer, or null once the round is over. */
export function current(g: Game): Card | null {
  return g.cards[g.picks.length] ?? null;
}

/** Answers the current question with `pick` (an answer index, or -1: out of
 * time). The index is not range-checked; any value but the right one is wrong.
 * Returns `g` itself when the round is already over. */
export function answer(g: Game, pick: number): Game {
  return current(g) ? { ...g, picks: [...g.picks, pick] } : g;
}

/** True once every dealt question has an answer. */
export function over(g: Game): boolean {
  return g.picks.length >= g.cards.length;
}

/** How many answers so far are right (the cabinet's payout input). */
export function correct(g: Game): number {
  return g.picks.filter((p, i) => p === g.cards[i].right).length;
}

/** Pay grade from right answers: 9+ S, 7-8 A, 5-6 B, otherwise C. */
export function grade(right: number): PayGrade {
  return right >= 9 ? "S" : right >= 7 ? "A" : right >= 5 ? "B" : "C";
}

/** Whether question number `i` (0-based) is the final, worth double on trivia night. */
export const isFinal = (i: number): boolean => i === ROUND - 1;

/** The night's points: one a right answer, two for the final. The cabinet's
 * payout stays on `correct`; the night's scoreboard counts these. */
export function points(g: Game): number {
  return g.picks.reduce(
    (sum, p, i) => sum + (p === g.cards[i]?.right ? (isFinal(i) ? 2 : 1) : 0),
    0,
  );
}
