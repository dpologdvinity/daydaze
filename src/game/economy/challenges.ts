// Today's challenges: one short, public game per ladder, each with a score to reach,
// the same three for everyone on a given (UTC) day. Reaching one pays a
// bonus on top of the game's prize, once a day. Pure.

import { beats, PRIZE_GAMES, PRIZE_TABLES, type PrizeGame } from "./prizes.ts";
import type { Ladder } from "../progression/progression.ts";

/** Challenges offered each day. */
export const CHALLENGES_PER_DAY = 3;
/** Coins paid the first time each day's challenge is reached. */
export const CHALLENGE_PAY = 50;

/** Milliseconds in a UTC day. */
const DAY_MS = 86_400_000;

/** One optional challenge. Session labels describe the actual normal round,
 * excluding travel and optional retries. */
export type Challenge = {
  game: PrizeGame;
  ladder: Ladder;
  grade: "A" | "B";
  target: number;
  session: string;
};

type Activity = { game: PrizeGame; session: string };

// Audited public, always-open routes. Prefer complete short rounds and free
// practice. Keep time-gated events, material-consuming crafting, partner-only
// and unverified account score paths out of the daily bonus rotation.
const POOLS: readonly {
  ladder: Ladder;
  activities: readonly [Activity, ...Activity[]];
}[] = [
  {
    ladder: "street",
    activities: [
      { game: "hoops", session: "60-second round" },
      { game: "paintball", session: "60-second round" },
      { game: "skate", session: "45-second run" },
      { game: "laser-tag", session: "60-second round" },
    ],
  },
  {
    ladder: "fame",
    activities: [
      { game: "dance-off", session: "30-second dance" },
      { game: "karaoke", session: "One song" },
      { game: "gymnastics", session: "18-second routine" },
      { game: "trivia", session: "One quiz" },
      { game: "skee-ball", session: "One set of rolls" },
      { game: "mini-golf", session: "Three self-paced holes" },
    ],
  },
  {
    ladder: "hustle",
    activities: [
      { game: "sushi", session: "60-second round" },
      { game: "feeding", session: "Eight feeding orders" },
      { game: "pottery", session: "One self-paced pot" },
    ],
  },
];

/** What is stored: the UTC day and the games already completed that day. */
export type ChallengeSave = { day: number; done: PrizeGame[] };

/** The whole UTC day number (days since 1970-01-01) of a time in ms. */
export function dayOf(ms: number): number {
  return Math.floor(ms / DAY_MS);
}

/** The Monday-to-Sunday UTC week a time falls in, as a whole number. */
export function weekOf(now: number): number {
  // 1970-01-01 was a Thursday, so shift three days to start weeks on Monday.
  return Math.floor((dayOf(now) + 3) / 7);
}

/** When a week begins, in ms: the inverse of `weekOf`. */
export function weekStartMs(week: number): number {
  return (week * 7 - 3) * DAY_MS;
}

/** Positive index for dates on either side of the epoch. */
function rotate(day: number, length: number): number {
  return ((day % length) + length) % length;
}

/** One activity per ladder every UTC day. Each pool completes a full cycle
 * before repeating. The more forgiving B goal rotates independently of game
 * choice so every activity has both a casual and an A-grade day. */
export function challengesFor(day: number): Challenge[] {
  if (!Number.isSafeInteger(day)) return [];
  const casual = rotate(day + Math.floor(day / POOLS.length), POOLS.length);
  return POOLS.map(({ ladder, activities }, index) => {
    const { game, session } =
      activities[rotate(day + index, activities.length)];
    const grade = index === casual ? "B" : "A";
    return {
      game,
      ladder,
      grade,
      session,
      target: PRIZE_TABLES[game].grades[grade === "B" ? 2 : 1],
    };
  });
}

/** Whether a score reaches a challenge's target. */
export function reaches(c: Challenge, score: number): boolean {
  return (
    Number.isFinite(score) &&
    (score === c.target || beats(c.game, score, c.target))
  );
}

/** Scores a finished game against today's challenges: the save to keep and
 * the bonus it pays (0 when it completes nothing new). */
export function completeChallenge(
  save: ChallengeSave,
  day: number,
  game: PrizeGame,
  score: number,
): { save: ChallengeSave; coins: number } {
  // Never rewind a claimed day when a clock correction or delayed write
  // arrives. Legacy receipts count against the same three-reward daily limit.
  if (!Number.isSafeInteger(day) || day < save.day) return { save, coins: 0 };
  const done = save.day === day ? save.done : [];
  const c = challengesFor(day).find((x) => x.game === game);
  if (
    !c ||
    done.length >= CHALLENGES_PER_DAY ||
    done.includes(game) ||
    !reaches(c, score)
  )
    return { save: { day, done }, coins: 0 };
  return { save: { day, done: [...done, game] }, coins: CHALLENGE_PAY };
}

/** Combine receipts when a graded score commits against a newer save. The
 * newer UTC day wins; within a day, keep every already-paid challenge. */
export function mergeChallengeReceipts(
  a: ChallengeSave,
  b: ChallengeSave,
): ChallengeSave {
  if (a.day > b.day) return a;
  if (b.day > a.day) return b;
  return { day: a.day, done: [...new Set([...a.done, ...b.done])] };
}

/** No challenges done yet. */
export const NO_CHALLENGES: ChallengeSave = { day: 0, done: [] };

/** The challenge record from storage; anything malformed starts afresh. */
export function cleanChallenges(value: unknown): ChallengeSave {
  if (typeof value !== "object" || value === null) return NO_CHALLENGES;
  const day: unknown = Reflect.get(value, "day");
  const done: unknown = Reflect.get(value, "done");
  if (
    typeof day !== "number" ||
    !Number.isSafeInteger(day) ||
    !Array.isArray(done)
  )
    return NO_CHALLENGES;
  const games = PRIZE_GAMES.filter((g) => done.includes(g));
  return { day, done: games };
}
