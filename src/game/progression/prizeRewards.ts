// Shared score grading and prize updates, independent of the full save shape:
// which XP ladder each scored game feeds, the grade XP, and the pure steps that
// grade a score and commit it. activities.ts re-exports these for the client;
// the server grades scores with the same helpers.
import {
  completeChallenge,
  dayOf,
  mergeChallengeReceipts,
  type ChallengeSave,
} from "../economy/challenges.ts";
import {
  beats,
  BEST_BONUS,
  prizeFor,
  type PrizeGame,
  type Bests,
} from "../economy/prizes.ts";
import { earn, type PayGrade } from "../economy/wallet.ts";
import { addXp, type Ladder, type Progression } from "./progression.ts";

/** The slice of the save a prize touches, so these helpers need no full save. */
type PrizeSave = {
  progression: Progression;
  coins: number;
  bests: Bests;
  challenges: ChallengeSave;
};

/** Exhaustive: a new scored game must choose its ladder here. */
export const GAME_LADDERS: Record<PrizeGame, Ladder> = {
  hoops: "street",
  penalties: "street",
  "field-goals": "street",
  bowling: "fame",
  "mini-golf": "fame",
  "driving-range": "street",
  skate: "street",
  gymnastics: "fame",
  "dance-off": "fame",
  "dance-battle": "fame",
  "dance-duet": "fame",
  fishing: "hustle",
  tennis: "street",
  "siren-song": "fame",
  "ice-show": "fame",
  "seal-show": "fame",
  runway: "fame",
  "fit-check": "fame",
  "laser-tag": "street",
  paintball: "street",
  barista: "hustle",
  "macaron-tower": "hustle",
  surf: "street",
  "skee-ball": "fame",
  "wine-pour": "hustle",
  nails: "hustle",
  boba: "hustle",
  "halo-halo": "hustle",
  patrol: "street",
  ramen: "hustle",
  sushi: "hustle",
  safari: "fame",
  curling: "street",
  feeding: "hustle",
  reef: "fame",
  speedway: "street",
  "jet-ski": "street",
  "bumper-cars": "street",
  "midway-whack": "fame",
  "midway-gallery": "street",
  "midway-squirt": "street",
  "midway-rings": "fame",
  "gem-glam": "fame",
  "star-siege": "street",
  trivia: "fame",
  "game-show": "fame",
  "cook-off": "hustle",
  volleyball: "street",
  "range-pistol": "street",
  "range-rifle": "street",
  "cliff-dive": "street",
  "speed-slide": "street",
  "pool-volleyball": "street",
  "water-guns": "street",
  karaoke: "fame",
  haunted: "street",
  "reef-dive": "fame",
  pottery: "hustle",
  "pet-show": "fame",
  "home-cooking": "hustle",
  crafting: "hustle",
};
/** XP a game pays for its grade. */
export const GRADE_XP: Record<PayGrade, number> = {
  C: 25,
  B: 45,
  A: 70,
  S: 100,
};
/** Extra XP for beating a personal best. */
const BEST_XP = 25;
/** Bonus XP for reaching a daily challenge; the server pays it too. */
export const CHALLENGE_XP = 75;

/** XP a finished game pays for its grade and a personal best (the daily
 * challenge bonus is on top). Shared with the server, which grades scores itself. */
export function prizeXp(grade: PayGrade, best: boolean): number {
  return GRADE_XP[grade] + (best ? BEST_XP : 0);
}

/** The shared entry point for present and future activity completions: adds
 * `xp` on `ladder` and pays any rank coins into the wallet. The same object
 * comes back when nothing was granted. */
export function rewardXp<T extends { progression: Progression; coins: number }>(
  s: T,
  ladder: Ladder,
  xp: number,
): T {
  const result = addXp(s.progression, ladder, xp);
  return result.progression === s.progression
    ? s
    : {
        ...s,
        progression: result.progression,
        coins: earn(s.coins, result.coins),
      };
}

/** Grades a finished game against the save: what the prize card shows.
 * Null for a score no game can produce. `coinMultiplier` scales the prize
 * coins only (not the daily challenge pay). */
export function scorePrize(
  s: PrizeSave,
  game: PrizeGame,
  score: number,
  now: number,
  coinMultiplier = 1,
) {
  if (!Number.isFinite(score) || Math.abs(score) >= 1e7) return null;
  const graded = prizeFor(game, score, s.bests[game]);
  // an event multiplier (Runway night) scales the pay after grading, so the
  // grade, the saved best and the reported score stay the real ones
  const prize = { ...graded, coins: graded.coins * coinMultiplier };
  const daily = completeChallenge(s.challenges, dayOf(now), game, score);
  const xp =
    prizeXp(prize.grade, prize.best) + (daily.coins > 0 ? CHALLENGE_XP : 0);
  return {
    prize,
    daily: daily.coins,
    challenges: daily.save,
    xp,
    coinMultiplier,
  };
}
/** What a graded game shows: the prize card, daily bonus coins, the updated
 * challenge record and the XP to pay. */
export type ScoredPrize = NonNullable<ReturnType<typeof scorePrize>>;

/** Commits a graded prize against the current save. Preserve ordinary grade
 * pay, but recheck one-time bonuses against any receipts and best scores
 * which landed since the card was graded. */
export function applyPrize<T extends PrizeSave>(
  s: T,
  game: PrizeGame,
  r: ScoredPrize,
): T {
  const priorReceipts =
    r.daily > 0
      ? { ...r.challenges, done: r.challenges.done.filter((g) => g !== game) }
      : r.challenges;
  const known = mergeChallengeReceipts(s.challenges, priorReceipts);
  const daily =
    r.daily > 0
      ? completeChallenge(known, r.challenges.day, game, r.prize.score)
      : { save: known, coins: 0 };
  const best = r.prize.best && beats(game, r.prize.score, s.bests[game]);
  const staleBest = r.prize.best && !best;
  const coins = r.prize.coins - (staleBest ? BEST_BONUS * r.coinMultiplier : 0);
  return rewardXp(
    {
      ...s,
      coins: earn(s.coins, coins + daily.coins),
      bests: best ? { ...s.bests, [game]: r.prize.score } : s.bests,
      challenges: daily.save,
    },
    GAME_LADDERS[game],
    prizeXp(r.prize.grade, best) + (daily.coins > 0 ? CHALLENGE_XP : 0),
  );
}
