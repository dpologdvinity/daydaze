// The glue between the client's local save and the server-owned progress of an
// account: adopt the server's XP and title, retry a busy server, and word the
// results (a score's note, a board's value and reset countdown). Pure, so the
// rules are tested without a browser or a network. Used by the client's
// progress loop with the typed calls in ./api.ts and the parsers in ../progress.ts.

import {
  PRIZE_GAMES,
  PRIZE_TABLES,
  type PrizeGame,
} from "../../game/economy/prizes.ts";
import {
  LADDERS,
  selectTitle,
  type Ladder,
} from "../../game/progression/progression.ts";
import { isWalkInVenue } from "../../game/city/buildings/walkIns.ts";
import type { CourierResult } from "../../game/city/events/courier.ts";
import type { Job } from "../../game/economy/shifts.ts";
import type { RoomId } from "../../game/rooms.ts";
import type { SaveV1 } from "../../game/save.ts";
import type { ScoreOutcome, ServerProgress } from "../progress.ts";
import type { ApiFailure, ApiResult } from "./api.ts";

/** Tries a write gets when the server says it is busy with another one. */
const BUSY_TRIES = 3;
/** Pause between busy retries, in ms. */
const BUSY_WAIT_MS = 1200;

/**
 * The save with the server's XP and title in place of its own. Events (which
 * night's XP was already paid) stay local. A title the server's XP hasn't
 * earned is dropped. Returns the same save when nothing changes, so adopting
 * a reply never sets off another sync.
 */
export function adoptServerProgress(
  save: SaveV1,
  server: Pick<ServerProgress, "xp" | "title" | "contracts"> & {
    hobbies?: string[];
  },
): SaveV1 {
  const { progression } = save;
  // Account XP only grows after loading the authoritative save. A progress
  // reply can arrive after a newer save reply, even with identical claims.
  const older =
    (save.hobbyCoins !== undefined ||
      progression.hobbies.some((claim) => !server.hobbies?.includes(claim))) &&
    LADDERS.some((ladder) => server.xp[ladder] < progression.xp[ladder]);
  const { street, fame, hustle } = older
    ? {
        street: Math.max(progression.xp.street, server.xp.street),
        fame: Math.max(progression.xp.fame, server.xp.fame),
        hustle: Math.max(progression.xp.hustle, server.xp.hustle),
      }
    : server.xp;
  const hobbies = server.hobbies
    ? [...new Set([...progression.hobbies, ...server.hobbies])]
    : progression.hobbies;
  const base = {
    ...progression,
    xp: { street, fame, hustle },
    title: null,
    hobbies,
  };
  const title = older ? progression.title : server.title;
  const next = title === null ? base : selectTitle(base, title);
  const same =
    next.xp.street === progression.xp.street &&
    next.xp.fame === progression.xp.fame &&
    next.xp.hustle === progression.xp.hustle &&
    next.title === progression.title &&
    next.hobbies.length === progression.hobbies.length &&
    next.hobbies.every((claim, index) => claim === progression.hobbies[index]);
  const contracts = server.contracts ?? save.contracts;
  const sameContracts =
    JSON.stringify(contracts) === JSON.stringify(save.contracts);
  return same && sameContracts
    ? save
    : { ...save, progression: next, ...(contracts ? { contracts } : {}) };
}

/**
 * Tracks the newest committed server progress revision adopted for the active
 * account so out-of-order HTTP replies or reverse server-side write order
 * never overwrite newer XP or titles with older snapshots.
 */
export function createProgressRevisionGate() {
  // The account whose revisions are tracked; a different account starts fresh.
  let activeAccount: string | null = null;
  // Highest revision accepted so far; null before any.
  let newestRev: number | null = null;
  return {
    /** Forgets all revisions (sign-in/out) and sets the tracked account (none by
     * default). A later `accept` for a different account replaces it and starts
     * fresh, so the account is not pinned. */
    reset(accountId: string | null = null): void {
      activeAccount = accountId;
      newestRev = null;
    },
    /** The newest accepted revision, or null. */
    currentRev(): number | null {
      return newestRev;
    },
    /**
     * True if the reply is not older than what was adopted. A reply without a
     * revision is accepted only while no revision has been seen.
     */
    accept(accountId: string, rev: number | undefined): boolean {
      if (accountId !== activeAccount) {
        activeAccount = accountId;
        newestRev = null;
      }
      if (rev === undefined) return newestRev === null;
      if (!Number.isSafeInteger(rev) || rev < 0) return false;
      if (newestRev !== null && rev < newestRev) return false;
      newestRev = rev;
      return true;
    },
  };
}

/** Runs a write again while the server answers 409 `busy`; any other result
 * (success, refusal, a dead network) is returned as it is. */
export async function retryBusy<T>(
  call: () => Promise<ApiResult<T>>,
  sleep: (ms: number) => Promise<void>,
): Promise<ApiResult<T>> {
  let result = await call();
  for (let tries = 1; tries < BUSY_TRIES; tries++) {
    if (result.ok || result.status !== 409 || result.error !== "busy") break;
    await sleep(BUSY_WAIT_MS);
    result = await call();
  }
  return result;
}

/** A failure that says nothing about whether the server would take the write:
 * no network, busy, rate limited, or a server error. Worth sending again
 * later; any other refusal is final. */
export function isTransient(failure: ApiFailure): boolean {
  return (
    failure.status === 0 || failure.status === 409 || failure.status >= 429
  );
}

/** The server's answer to a walk-in venue's visit before it has seen her inside. */
export const NOT_IN_VENUE = "not-in-venue";

/**
 * The queued first visits worth sending now, in order. A walk-in venue's
 * visit is only sent while she is inside it (the server refuses it
 * otherwise), so one she has left waits, unsent, for her next entry; it never
 * holds up the visits behind it.
 */
export function visitsToSend(queued: Iterable<RoomId>, here: RoomId): RoomId[] {
  return [...queued].filter((room) => room === here || !isWalkInVenue(room));
}

/** A score waiting to reach the server after a transient failure. */
export type PendingScore = {
  accountId: string;
  game: PrizeGame;
  score: number;
  contractId?: string;
};

/** Maximum failed scores kept in memory for retry; oldest are dropped first. */
export const MAX_PENDING_SCORES = 20;

/** Appends a score to the bounded retry queue, dropping the oldest if full. */
export function enqueueScore(
  queue: readonly PendingScore[],
  entry: PendingScore,
  max = MAX_PENDING_SCORES,
): PendingScore[] {
  if (max <= 0) return [];
  const next =
    queue.length >= max ? queue.slice(queue.length - max + 1) : [...queue];
  next.push(entry);
  return next;
}

/** Removes a specific entry by identity so concurrent eviction cannot drop a
 * different queued score. */
export function dequeueScore(
  queue: readonly PendingScore[],
  entry: PendingScore,
): PendingScore[] {
  return queue.filter((item) => item !== entry);
}

/** A courier contract settlement waiting to reach the server after a transient failure. */
export type PendingCourierSettle = {
  accountId: string;
  claimId: string;
  outcome: CourierResult;
  health: number;
};

/** Maximum failed courier settlements kept for retry; oldest are dropped first. */
export const MAX_PENDING_COURIER = 20;

/** Appends a courier settlement, replacing any existing entry for the same
 * account and claimId, and dropping oldest entries when over `max`. */
export function enqueueCourierSettle(
  queue: readonly PendingCourierSettle[],
  entry: PendingCourierSettle,
  max = MAX_PENDING_COURIER,
): PendingCourierSettle[] {
  if (max <= 0) return [];
  const filtered = queue.filter(
    (item) =>
      !(item.accountId === entry.accountId && item.claimId === entry.claimId),
  );
  const next =
    filtered.length >= max
      ? filtered.slice(filtered.length - max + 1)
      : filtered;
  next.push(entry);
  return next;
}

/** Removes a specific courier settlement entry by identity. */
export function dequeueCourierSettle(
  queue: readonly PendingCourierSettle[],
  entry: PendingCourierSettle,
): PendingCourierSettle[] {
  return queue.filter((item) => item !== entry);
}

/** A finished shift waiting to settle after a transient failure or cooldown. */
export type PendingShift = {
  accountId: string;
  settlementId: string;
  job: Job;
  right: number;
  tips: number;
};

/** Appends a shift settlement, preserving any existing entry for the same
 * account and settlementId so an immutable shift payload is never overwritten.
 * Never evicts unacknowledged settlements: each stays until success or a
 * definitive server refusal. */
export function enqueueShift(
  queue: readonly PendingShift[],
  entry: PendingShift,
): PendingShift[] {
  if (
    queue.some(
      (item) =>
        item.accountId === entry.accountId &&
        item.settlementId === entry.settlementId,
    )
  )
    return [...queue];
  return [...queue, entry];
}

/** Removes a specific shift settlement entry by identity. */
export function dequeueShift(
  queue: readonly PendingShift[],
  entry: PendingShift,
): PendingShift[] {
  return queue.filter((item) => item !== entry);
}

/** The line under a prize about what the server did with the score. The local
 * result always stands; this only says whether it reached the account. */
export function scoreNote(result: ApiResult<ScoreOutcome>): string {
  if (result.ok) {
    return result.value.capped
      ? "Daily XP limit reached"
      : `${result.value.dailyXpLeft.toLocaleString("en-US")} XP left today`;
  }
  if (result.status === 0)
    return "Offline: this score is saved on this device.";
  if (result.status === 429)
    return "Slow down: this score didn't reach the board.";
  return "This score didn't reach the weekly board.";
}

/** Time units in ms, for weekCountdown. */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How long until the weekly boards reset: "3d 5h", "5h 10m", "8m". */
export function weekCountdown(endsAt: number, now: number): string {
  const left = endsAt - now;
  if (left < MINUTE) return "under a minute";
  if (left >= DAY)
    return `${Math.floor(left / DAY)}d ${Math.floor((left % DAY) / HOUR)}h`;
  if (left >= HOUR)
    return `${Math.floor(left / HOUR)}h ${Math.floor((left % HOUR) / MINUTE)}m`;
  return `${Math.ceil(left / MINUTE)}m`;
}

/** Which weekly board: one minigame's best scores, or one ladder's XP. */
export type BoardChoice = { game: PrizeGame } | { ladder: Ladder };

/** Reads a board picker's value ("ladder:fame", "game:bowling"); null for
 * anything else. */
export function boardChoice(value: string): BoardChoice | null {
  const [kind, name] = value.split(":");
  if (kind === "ladder") {
    const ladder = LADDERS.find((l) => l === name);
    return ladder ? { ladder } : null;
  }
  if (kind === "game") {
    const game = PRIZE_GAMES.find((g) => g === name);
    return game ? { game } : null;
  }
  return null;
}

/** A board line's value: a game's own score format, or a ladder's XP. */
export function boardValue(board: BoardChoice, value: number): string {
  return "game" in board
    ? PRIZE_TABLES[board.game].format(value)
    : `${value.toLocaleString("en-US")} XP`;
}
