// Buzzer & Wheel, game-show night's minigame rules. Eight rounds: a prompt
// shows one clue at a time, you buzz in (the fewer clues seen, the bigger the
// stake), pick the answer, and a right answer spins the wheel. Wrong answers
// lock you out of the round and cost half the stake. The wheel's landing wedge
// comes from a seeded hash, so a seed and a round fix every result. Pure.

import { CLUES } from "./gameShowClues.ts";
import type { ClueCategory } from "./gameShowClues.ts";

/** Rounds in a show. */
export const ROUNDS = 8;
/** Clues a prompt reveals, one by one. */
export const CLUE_COUNT = 3;
/** Points for a right answer by the number of clues seen at the buzz (1 clue
 * is 300, 2 is 200, 3 is 100). */
const STAKES = [300, 200, 100] as const;
/** What a second free spin pays instead of a third spin. */
export const FREE_SPIN_CONSOLATION = 100;

/** One slice of the wheel. `cash` and `bonus` both add `value` to the stake
 * (they differ only in how the wheel labels them); `double` doubles it; `free-spin`
 * pays FREE_SPIN_CONSOLATION and spins once more (see settleWheel). */
export type Wedge =
  | { kind: "cash"; value: number }
  | { kind: "bonus"; value: number }
  | { kind: "double" }
  /** Loses this round's points only; earlier rounds are safe. */
  | { kind: "bankrupt" }
  | { kind: "free-spin" };

/** The wheel, in clockwise order; a landing is an index into this list. */
export const WEDGES: readonly Wedge[] = [
  { kind: "cash", value: 100 },
  { kind: "double" },
  { kind: "cash", value: 150 },
  { kind: "bankrupt" },
  { kind: "cash", value: 300 },
  { kind: "free-spin" },
  { kind: "bonus", value: 250 },
  { kind: "cash", value: 200 },
];

/** One prompt: three clues that get easier, four shuffled answers. */
export type Card = {
  category: ClueCategory;
  clues: readonly [string, string, string];
  answers: readonly string[];
  /** Index into `answers` of the right one. */
  right: number;
};

/** What one finished round scored. */
export type RoundResult = {
  /** Clues seen when you buzzed, or null when you never did. */
  buzzedAt: number | null;
  right: boolean;
  /** The points a right answer was worth before the wheel. */
  stake: number;
  /** Wedge indices landed on, in order (empty unless you answered right). */
  wedges: readonly number[];
  /** This round's points: the wheel's result, a penalty or 0. */
  score: number;
};

/** A whole show, immutable: playRound returns a new one. */
export type Show = {
  /** Fixes the prompts, their answer order and every wheel landing. */
  seed: number;
  cards: readonly Card[];
  /** One per finished round; its length is the current round. */
  results: readonly RoundResult[];
};

/** A buzz: clues seen (1 to 3) and the answer picked; null when nobody buzzed. */
export type Buzz = { at: number; pick: number } | null;

/** A float in [0, 1) fixed by three integers (an integer hash, no state). */
function rand(seed: number, a: number, b: number): number {
  let h =
    Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(a + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) ^ Math.imul(b + 7, 0x297a2d39);
  h = Math.imul(h ^ (h >>> 13), 0x85ebca6b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// A seeded Fisher-Yates shuffle (a copy); `salt` makes each shuffle in a show
// independent.
function shuffled<T>(items: readonly T[], seed: number, salt: number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand(seed, salt, i) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Eight distinct prompts, with their answers in a shuffled order. */
export function newShow(seed: number): Show {
  const cards = shuffled(CLUES, seed, 0)
    .slice(0, ROUNDS)
    .map((clue, k): Card => {
      const order = shuffled([0, 1, 2, 3], seed, k + 1);
      return {
        category: clue.category,
        clues: clue.clues,
        answers: order.map((i) => clue.answers[i] ?? ""),
        right: order.indexOf(0),
      };
    });
  return { seed, cards, results: [] };
}

/** The card being played, or null once the show is over. */
export const current = (s: Show): Card | null =>
  s.cards[s.results.length] ?? null;
/** Whether every round has been played. */
export const over = (s: Show): boolean => s.results.length >= s.cards.length;

/** Points a right answer is worth after seeing `at` clues. */
export const stakeFor = (at: number): number =>
  STAKES[Math.min(Math.max(at, 1), CLUE_COUNT) - 1] ?? 0;
/** What a wrong buzz costs: half the stake it would have won. */
export const penaltyFor = (at: number): number => stakeFor(at) / 2;

/** The wedge index spin number `n` (0, or 1 for the spin a free spin earns) of
 * round `round` lands on. */
export function spin(seed: number, round: number, n: number): number {
  return Math.floor(rand(seed, 100 + round, n) * WEDGES.length);
}

// The round's points after one landing on `wedge` with `stake` banked.
function apply(wedge: Wedge, stake: number): number {
  switch (wedge.kind) {
    case "cash":
    case "bonus":
      return stake + wedge.value;
    case "double":
      return stake * 2;
    case "bankrupt":
      return 0;
    case "free-spin":
      return stake + FREE_SPIN_CONSOLATION;
  }
}

/** Plays a stake through the wheel, given the wedges it would land on: a free
 * spin takes the second one, and only the second counts. */
export function settleWheel(
  stake: number,
  landings: readonly number[],
): { wedges: readonly number[]; score: number } {
  const first = WEDGES[landings[0] ?? 0] ?? WEDGES[0];
  if (first?.kind === "free-spin" && landings[1] !== undefined) {
    const second = WEDGES[landings[1]];
    return {
      wedges: [landings[0] ?? 0, landings[1]],
      score: second ? apply(second, stake) : stake,
    };
  }
  return {
    wedges: [landings[0] ?? 0],
    score: first ? apply(first, stake) : stake,
  };
}

/** Plays out the current round. A finished show returns itself. */
export function playRound(show: Show, buzz: Buzz): Show {
  const card = current(show);
  if (!card) return show;
  const round = show.results.length;
  let result: RoundResult;
  if (!buzz)
    result = { buzzedAt: null, right: false, stake: 0, wedges: [], score: 0 };
  else if (buzz.pick !== card.right)
    result = {
      buzzedAt: buzz.at,
      right: false,
      stake: 0,
      wedges: [],
      score: -penaltyFor(buzz.at),
    };
  else {
    const stake = stakeFor(buzz.at);
    const { wedges, score } = settleWheel(stake, [
      spin(show.seed, round, 0),
      spin(show.seed, round, 1),
    ]);
    result = { buzzedAt: buzz.at, right: true, stake, wedges, score };
  }
  return { ...show, results: [...show.results, result] };
}

/** The show's total. It is clamped after each round, so a loss with nothing
 * banked costs nothing and never digs a hole the next win must fill. */
export const total = (s: Show): number =>
  s.results.reduce((sum, r) => Math.max(0, sum + r.score), 0);

/** A wedge's face on the wheel: "+150", "x2", "Bankrupt", "Free spin". */
export function wedgeLabel(wedge: Wedge): string {
  switch (wedge.kind) {
    case "cash":
      return `+${wedge.value}`;
    case "bonus":
      return `Bonus +${wedge.value}`;
    case "double":
      return "Double";
    case "bankrupt":
      return "Bankrupt";
    case "free-spin":
      return "Free spin";
  }
}

/** The wedge indices the wheel's sweep lights up: a full lap, then on to each
 * landing in turn, starting after wedge `from`. The last one is the landing. */
export function sweepPath(landings: readonly number[], from: number): number[] {
  const path: number[] = [];
  let at = from;
  for (const landing of landings) {
    const steps =
      WEDGES.length + ((landing - at + WEDGES.length) % WEDGES.length);
    for (let i = 1; i <= steps; i++) path.push((at + i) % WEDGES.length);
    at = landing;
  }
  return path;
}
