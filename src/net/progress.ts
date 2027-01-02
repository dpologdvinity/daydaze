// What the server says about an account's progress: totals, what a score or a
// visit paid, and the weekly boards. Every reply is validated before use, like
// the rest of the API (see client/api.ts); anything off is refused as null.
// Pure parsers and types shared with the Worker; no network access here.

import { cleanAchievementIds } from "../game/economy/achievementProgress.ts";
import { LADDERS, type Ladder } from "../game/progression/progression.ts";
import {
  COURIER_DROPS,
  isCourierClaimId,
} from "../game/city/events/courier.ts";
import type { PayGrade } from "../game/economy/wallet.ts";

/** The server's numbers for the signed-in account. */
export type ServerProgress = {
  xp: Record<Ladder, number>;
  /** "<ladder>:<rank>", or null. */
  title: string | null;
  /** Score XP the daily cap still allows today. */
  dailyXpLeft: number;
  /** Committed progress row revision, monotonically increasing per account;
   * absent on replies from older paths. */
  rev?: number;
  achievementClaims?: string[];
};

/** Error code returned (HTTP 409) when a shift arrives inside the account cooldown. */
export const SHIFT_COOLDOWN = "shift-cooldown";
/** Error code returned (HTTP 409) when starting a courier contract away from pickup. */
export const COURIER_NOT_AT_PICKUP = "not-at-pickup";
/** Error code returned (HTTP 409) when settling a delivery before pickup/drop are observed. */
export const COURIER_ROUTE_INCOMPLETE = "route-incomplete";

/** HTTP response header carrying the committed progress revision on save replies. */
export const PROGRESS_REV_HEADER = "X-Daydaze-Progress-Rev";

/** Parses a progress revision from JSON or an HTTP header string. */
export function parseProgressRev(value: unknown): number | undefined {
  if (typeof value === "number")
    return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
  if (typeof value === "string" && /^\d+$/.test(value)) {
    const n = Number(value);
    return Number.isSafeInteger(n) && n >= 0 ? n : undefined;
  }
  return undefined;
}

/** A graded minigame: what the server decided it was worth. */
export type ScoreOutcome = ServerProgress & {
  grade: PayGrade;
  ladder: Ladder;
  /** XP actually added, after the daily cap. */
  gained: number;
  /** A new all-time personal best. */
  best: boolean;
  /** The daily cap cut the award short (possibly to nothing). */
  capped: boolean;
};
/** A first visit to a place, a joined city event or a club night: XP once,
 * then nothing. */
export type VisitOutcome = ServerProgress & { ladder: Ladder; gained: number };
/** One line of a weekly board; `value` is a score or an XP total. */
export type BoardEntry = { rank: number; name: string; value: number };
/** A weekly board. `you` is the caller's own line, null before they have one. */
export type Board = {
  week: number;
  /** When the week began and ends, in ms, for the reset countdown. */
  startsAt: number;
  endsAt: number;
  entries: BoardEntry[];
  you: { rank: number; value: number } | null;
};

/** Valid pay grades, best first. */
const GRADES: readonly PayGrade[] = ["S", "A", "B", "C"];
/** A board never lists more than this many lines. */
const MAX_ENTRIES = 100;

/** An object's entries as a Map (empty for non-objects). */
function fields(value: unknown): Map<string, unknown> {
  return new Map(
    typeof value === "object" && value !== null ? Object.entries(value) : [],
  );
}
/** A non-negative safe integer. */
function whole(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}
function isLadder(value: unknown): value is Ladder {
  return LADDERS.some((ladder) => ladder === value);
}
function isGrade(value: unknown): value is PayGrade {
  return GRADES.some((grade) => grade === value);
}

/** `GET /api/progress`, and the totals inside every other progress reply. */
export function parseProgress(value: unknown): ServerProgress | null {
  const f = fields(value);
  const xp = fields(f.get("xp"));
  const street = xp.get("street");
  const fame = xp.get("fame");
  const hustle = xp.get("hustle");
  const title = f.get("title");
  const dailyXpLeft = f.get("dailyXpLeft");
  if (
    !whole(street) ||
    !whole(fame) ||
    !whole(hustle) ||
    (title !== null && typeof title !== "string") ||
    !whole(dailyXpLeft)
  )
    return null;
  const rawClaims = f.get("achievementClaims");
  const achievementClaims = cleanAchievementIds(rawClaims);
  if (
    f.has("achievementClaims") &&
    (!Array.isArray(rawClaims) || achievementClaims.length !== rawClaims.length)
  )
    return null;
  const base = {
    xp: { street, fame, hustle },
    title,
    dailyXpLeft,
    ...(f.has("achievementClaims") ? { achievementClaims } : {}),
  };
  if (!f.has("rev")) return base;
  const rev = f.get("rev");
  if (!whole(rev)) return null;
  return { ...base, rev };
}

/** `POST /api/progress/score`. */
export function parseScoreOutcome(value: unknown): ScoreOutcome | null {
  const progress = parseProgress(value);
  const f = fields(value);
  const grade = f.get("grade");
  const ladder = f.get("ladder");
  const gained = f.get("gained");
  const best = f.get("best");
  const capped = f.get("capped");
  return progress &&
    isGrade(grade) &&
    isLadder(ladder) &&
    whole(gained) &&
    typeof best === "boolean" &&
    typeof capped === "boolean"
    ? { ...progress, grade, ladder, gained, best, capped }
    : null;
}

/** `POST /api/progress/visit`, `/city-event` and `/event-night`. */
export function parseVisitOutcome(value: unknown): VisitOutcome | null {
  const progress = parseProgress(value);
  const f = fields(value);
  const ladder = f.get("ladder");
  const gained = f.get("gained");
  return progress && isLadder(ladder) && whole(gained)
    ? { ...progress, ladder, gained }
    : null;
}

/** A server-issued courier contract handle used to settle Street XP once. */
export type CourierClaim = { id: string; drop: number; endsAt: number };

/** `POST /api/progress/courier/start`. */
export function parseCourierClaim(value: unknown): CourierClaim | null {
  const f = fields(value);
  const id = f.get("id");
  const drop = f.get("drop");
  const endsAt = f.get("endsAt");
  return isCourierClaimId(id) &&
    whole(drop) &&
    drop < COURIER_DROPS.length &&
    whole(endsAt) &&
    endsAt > 0
    ? { id, drop, endsAt }
    : null;
}

/** `GET /api/leaderboard/...`: a malformed line refuses the whole board. */
export function parseBoard(value: unknown): Board | null {
  const f = fields(value);
  const week = f.get("week");
  const startsAt = f.get("startsAt");
  const endsAt = f.get("endsAt");
  const list = f.get("entries");
  if (
    !whole(week) ||
    !whole(startsAt) ||
    !whole(endsAt) ||
    !Array.isArray(list) ||
    list.length > MAX_ENTRIES
  )
    return null;
  const entries: BoardEntry[] = [];
  for (const item of list) {
    const e = fields(item);
    const rank = e.get("rank");
    const name = e.get("name");
    const score = e.get("value");
    if (
      !whole(rank) ||
      rank < 1 ||
      typeof name !== "string" ||
      name === "" ||
      name.length > 64 ||
      typeof score !== "number" ||
      !Number.isFinite(score)
    )
      return null;
    entries.push({ rank, name, value: score });
  }
  const mine = f.get("you");
  if (mine === null) return { week, startsAt, endsAt, entries, you: null };
  const y = fields(mine);
  const rank = y.get("rank");
  const score = y.get("value");
  return whole(rank) &&
    rank >= 1 &&
    typeof score === "number" &&
    Number.isFinite(score)
    ? { week, startsAt, endsAt, entries, you: { rank, value: score } }
    : null;
}
