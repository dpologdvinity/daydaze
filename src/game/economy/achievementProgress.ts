// Persistent achievement collection. Reuses the catalog and thresholds, counts
// real completed games, and derives lifetime lower bounds from existing save
// journals. Account collections are cosmetic until a server verifies XP grants.
import { mayEnter } from "../core/age.ts";
import { isRecord, typedKeys } from "../core/typed.ts";
import { SECRET_CHAIN_IDS } from "../hobbies/secretChains.ts";
import type { Progression } from "../progression/progression.ts";
import type { RoomId } from "../rooms.ts";
import { rewardXp } from "../progression/prizeRewards.ts";
import { ACHIEVEMENTS } from "./achievementCatalog.ts";
import {
  ACTION_XP,
  cleanStats,
  displayed,
  isMet,
  NO_STATS,
  TIER_XP,
  type Stats,
} from "./achievements.ts";
import type { StatKey } from "./achievementTypes.ts";
import {
  gradeFor,
  type Bests,
  PRIZE_GAMES,
  PRIZE_TABLES,
  type PrizeGame,
} from "./prizes.ts";
import type { PayGrade } from "./wallet.ts";

// Rows whose activity has a reliable producer in the game. Other catalog
// entries remain dormant until their corresponding activity counter is wired.
const TRACKED = new Set<StatKey>([
  "gamesPlayed",
  "gamesWon",
  "gradesS",
  "gameVariety",
  "placesVisited",
  "closetSetsClaimed",
  "goldStickers",
  "karaokeSongs",
  "karaokeHighScores",
  "fishSpecies",
  "cropsHarvested",
  "carsOwned",
  "daysPlayed",
  "secretsFound",
]);
const CATALOG = ACHIEVEMENTS.filter((a) => TRACKED.has(a.when.stat));
const MAX_COUNT = 1_000_000;

export type AchievementProgress = {
  stats: Stats;
  claimed: string[];
  /** Account settlement receipts, replaced by the server on hydration. */
  accountClaims?: string[];
  seen: string[];
  equipped: string | null;
  lastDay: number;
};

/** The slice of a save these rules read and write. Structural, so this pure
 * module never imports save.ts (which imports it); SaveV1 satisfies it. */
export type AchievementSave = {
  progression: Progression;
  coins: number;
  bests: Bests;
  visited: readonly RoomId[];
  sets: readonly unknown[];
  garage: readonly unknown[];
  secretChains?: { steps: Readonly<Record<string, number | undefined>> };
  fishJournal: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  farm: {
    mastery: Readonly<Record<string, { harvests?: number } | undefined>>;
  };
  garden: {
    mastery: Readonly<Record<string, { harvests?: number } | undefined>>;
  };
  streak: { last: number; days: readonly unknown[] };
  achievements?: AchievementProgress;
};

function fresh(): AchievementProgress {
  return {
    stats: { ...NO_STATS },
    claimed: [],
    seen: [],
    equipped: null,
    lastDay: 0,
  };
}

function earned(stats: Stats, id: unknown) {
  return CATALOG.find((a) => a.id === id && isMet(stats, a.when));
}

function cleanIds(value: unknown, stats: Stats): string[] {
  return Array.isArray(value)
    ? [...new Set(value)].filter(
        (id): id is string => typeof id === "string" && !!earned(stats, id),
      )
    : [];
}

/** Storage data is bounded and cannot select an unknown or unearned badge. */
export function cleanAchievementProgress(
  raw: unknown,
): AchievementProgress | undefined {
  if (!isRecord(raw)) return undefined;
  const stats = cleanStats(raw.stats);
  for (const key of typedKeys(stats)) {
    stats[key] = TRACKED.has(key) ? Math.min(MAX_COUNT, stats[key]) : 0;
  }
  const claimed = cleanIds(raw.claimed, stats);
  const accountClaims = cleanAchievementIds(raw.accountClaims);
  return {
    stats,
    claimed,
    ...(Array.isArray(raw.accountClaims) ? { accountClaims } : {}),
    seen: cleanIds(raw.seen, stats),
    equipped: earned(stats, raw.equipped)?.id ?? null,
    lastDay:
      typeof raw.lastDay === "number" &&
      Number.isSafeInteger(raw.lastDay) &&
      raw.lastDay > 0
        ? raw.lastDay
        : 0,
  };
}

function publicGame(game: PrizeGame, adult: boolean): boolean {
  return (
    mayEnter(PRIZE_TABLES[game].room, adult) && (adult || game !== "wine-pour")
  );
}

/** Existing records prove at least one result for each best/landed species. */
export function refreshAchievements<S extends AchievementSave>(
  save: S,
  adult: boolean,
): S {
  const previous = save.achievements ?? fresh();
  const stats = { ...previous.stats };
  const raise = (key: StatKey, count: number) => {
    stats[key] = Math.min(MAX_COUNT, Math.max(stats[key], count));
  };
  const played = PRIZE_GAMES.filter(
    (game) => publicGame(game, adult) && save.bests[game] !== undefined,
  );
  const grades = played.map((game) => gradeFor(game, save.bests[game] ?? 0));
  raise("gamesPlayed", played.length);
  // S is the top grade across the heterogeneous games, our shared win criterion.
  raise("gamesWon", grades.filter((g) => g === "S").length);
  raise("gradesS", grades.filter((g) => g === "S").length);
  raise("gameVariety", played.length);
  raise("goldStickers", grades.filter((g) => g === "S").length);
  raise(
    "placesVisited",
    save.visited.filter((room) => mayEnter(room, adult)).length,
  );
  raise("closetSetsClaimed", save.sets.length);
  raise("carsOwned", save.garage.length);
  raise(
    "secretsFound",
    SECRET_CHAIN_IDS.reduce(
      (sum, id) => sum + (save.secretChains?.steps[id] ?? 0),
      0,
    ),
  );
  const karaoke = save.bests.karaoke;
  if (karaoke !== undefined) {
    raise("karaokeSongs", 1);
    raise("karaokeHighScores", gradeFor("karaoke", karaoke) === "S" ? 1 : 0);
  }
  raise(
    "fishSpecies",
    new Set(
      Object.values(save.fishJournal).flatMap((records) =>
        Object.keys(records),
      ),
    ).size,
  );
  raise(
    "cropsHarvested",
    [
      ...Object.values(save.farm.mastery),
      ...Object.values(save.garden.mastery),
    ].reduce((sum, record) => sum + (record?.harvests ?? 0), 0),
  );
  const day = save.streak.last;
  raise(
    "daysPlayed",
    Math.max(
      save.streak.days.length,
      previous.stats.daysPlayed + (day > previous.lastDay ? 1 : 0),
    ),
  );
  const lastDay = Math.max(previous.lastDay, day);
  if (
    save.achievements &&
    lastDay === previous.lastDay &&
    CATALOG.every((a) => stats[a.when.stat] === previous.stats[a.when.stat])
  )
    return save;
  return { ...save, achievements: { ...previous, stats, lastDay } };
}

/** Called with an actual graded completion, once in the prize transition. */
export function recordAchievementGame<S extends AchievementSave>(
  save: S,
  game: PrizeGame,
  grade: PayGrade,
  adult: boolean,
): S {
  if (!publicGame(game, adult)) return save;
  const previous = save.achievements ?? fresh();
  const stats = { ...previous.stats };
  const increment = (key: StatKey) => {
    stats[key] = Math.min(MAX_COUNT, stats[key] + 1);
  };
  increment("gamesPlayed");
  if (grade === "S") {
    increment("gamesWon");
    increment("gradesS");
  }
  if (game === "karaoke") {
    increment("karaokeSongs");
    if (grade === "S") increment("karaokeHighScores");
  }
  return refreshAchievements(
    { ...save, achievements: { ...previous, stats } },
    adult,
  );
}

/** Display masked secrets, progress and earned status; never expose hidden targets. */
export function achievementRows(
  progress: AchievementProgress | undefined,
  guest = true,
) {
  const state = progress ?? fresh();
  return CATALOG.map((a) => {
    const unlocked = isMet(state.stats, a.when);
    return {
      id: a.id,
      tier: a.tier,
      ...displayed(a, unlocked),
      earned: unlocked,
      claimed: (guest ? state.claimed : (state.accountClaims ?? [])).includes(
        a.id,
      ),
      seen: state.seen.includes(a.id),
      equipped: state.equipped === a.id,
      current:
        a.hidden && !unlocked
          ? 0
          : Math.min(state.stats[a.when.stat], a.when.atLeast),
      target: a.hidden && !unlocked ? 0 : a.when.atLeast,
      xp: TIER_XP[a.tier],
    };
  });
}

/** Mark a reward claimed atomically with guest XP. Accounts earn a cosmetic badge. */
export function claimAchievement<S extends AchievementSave>(
  save: S,
  id: string,
  guest: boolean,
): S {
  const state = save.achievements;
  const entry = state && earned(state.stats, id);
  if (!guest || !entry || !state || state.claimed.includes(id)) return save;
  const next = {
    ...save,
    achievements: { ...state, claimed: [...state.claimed, id] },
  };
  return rewardXp(next, ACTION_XP[entry.when.stat].ladder, TIER_XP[entry.tier]);
}

export function equipAchievement<S extends AchievementSave>(
  save: S,
  id: string | null,
): S {
  const state = save.achievements;
  if (
    !state ||
    state.equipped === id ||
    (id !== null && !earned(state.stats, id))
  )
    return save;
  return { ...save, achievements: { ...state, equipped: id } };
}

export function dismissAchievement<S extends AchievementSave>(
  save: S,
  id: string,
): S {
  const state = save.achievements;
  if (!state || state.seen.includes(id) || !earned(state.stats, id))
    return save;
  return { ...save, achievements: { ...state, seen: [...state.seen, id] } };
}

/** Known public ids for the account receipt parser. */
export function cleanAchievementIds(raw: unknown): string[] {
  return Array.isArray(raw)
    ? [...new Set(raw)].filter(
        (id): id is string =>
          typeof id === "string" && CATALOG.some((a) => a.id === id),
      )
    : [];
}

/** Lower bounds the account server can prove from its own scored games and visits. */
export function verifiedAchievementStats(
  bests: Bests,
  visited: readonly RoomId[],
): Stats {
  const games = PRIZE_GAMES.filter(
    (game) => publicGame(game, false) && bests[game] !== undefined,
  );
  const gold = games.filter(
    (game) => gradeFor(game, bests[game] ?? 0) === "S",
  ).length;
  return {
    ...NO_STATS,
    gamesPlayed: games.length,
    gamesWon: gold,
    gradesS: gold,
    gameVariety: games.length,
    goldStickers: gold,
    placesVisited: new Set(visited.filter((room) => mayEnter(room, false)))
      .size,
    karaokeSongs: bests.karaoke === undefined ? 0 : 1,
    karaokeHighScores:
      bests.karaoke !== undefined && gradeFor("karaoke", bests.karaoke) === "S"
        ? 1
        : 0,
  };
}

/** A reward validated against server-owned evidence, never the uploaded stats. */
export function verifiedAchievementReward(stats: Stats, id: string) {
  const entry = earned(stats, id);
  return entry
    ? { ladder: ACTION_XP[entry.when.stat].ladder, xp: TIER_XP[entry.tier] }
    : null;
}

/** Adopt receipts even if local stats are behind, since server claims cannot repeat. */
export function withAccountAchievementClaims<S extends AchievementSave>(
  save: S,
  claims: string[],
): S {
  const state = save.achievements ?? fresh();
  if (JSON.stringify(state.accountClaims) === JSON.stringify(claims))
    return save;
  return { ...save, achievements: { ...state, accountClaims: claims } };
}

/** Merge monotonic records from the same player without adding duplicated counters.
 * Only missing guest claims are paid onto the winning local snapshot. Account
 * receipts merge for display, while the server remains the exclusive payer. */
export function mergeAchievementProgress<S extends AchievementSave>(
  base: S,
  incoming: S,
  guest: boolean,
): S {
  const other = incoming.achievements;
  if (!other) return base;
  const current = base.achievements ?? fresh();
  const stats = { ...current.stats };
  for (const key of typedKeys(stats))
    stats[key] = Math.max(stats[key], other.stats[key]);
  const accountClaims = cleanAchievementIds([
    ...(current.accountClaims ?? []),
    ...(other.accountClaims ?? []),
  ]);
  const merged: AchievementProgress = {
    ...current,
    stats,
    seen: cleanIds([...current.seen, ...other.seen], stats),
    lastDay: Math.max(current.lastDay, other.lastDay),
    ...(current.accountClaims || other.accountClaims ? { accountClaims } : {}),
  };
  let next: S = { ...base, achievements: merged };
  // The other tab's XP totals alone are not a reliable reward receipt: add only
  // the previously unclaimed bonus to the winning snapshot.
  if (guest)
    for (const id of other.claimed) next = claimAchievement(next, id, true);
  else
    next = {
      ...next,
      achievements: {
        ...merged,
        claimed: cleanIds([...current.claimed, ...other.claimed], stats),
      },
    };
  return JSON.stringify(next.achievements) === JSON.stringify(base.achievements)
    ? base
    : next;
}
