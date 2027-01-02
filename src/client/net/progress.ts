// Reports what an account earns to the server, which owns its XP and title.
// The local save is paid first, so the game works offline and a failed call
// never loses the result; a reply then replaces the local XP and title with
// the server's. Guests never call (their progress stays on the device).
//
// Every `report*` function is called from the game (App.tsx runs the flushes
// every 30 seconds, on reconnect and on room changes). Writes that must not be
// lost (shifts, courier runs, first visits) are queued in `localStorage`
// (validated on load) and retried; scores are queued in memory only, so a
// reload drops them. The transport and the retry/ordering rules are in
// `src/net/client/progressSync.ts`; reply ordering is in `progressRevision.ts`.
import type { CityAttendanceKind } from "../../game/city/events/cityEventKinds.ts";
import {
  COURIER_DROPS,
  COURIER_PICKUPS,
  isCourierClaimId,
  isCourierResult,
  type CourierResult,
} from "../../game/city/events/courier.ts";
import { mayEnter } from "../../game/core/age.ts";
import { schedule } from "../../game/events/events.ts";
import type { ContractAction } from "../../game/economy/contractSession.ts";
import type { PrizeGame } from "../../game/economy/prizes.ts";
import { ROOMS, type RoomId } from "../../game/rooms.ts";
import {
  isJob,
  isShiftSettlementId,
  isValidShiftResult,
  type Job,
  type ShiftResult,
} from "../../game/economy/shifts.ts";
import { mayPush } from "../../net/client/saveSync.ts";
import type { ApiResult } from "../../net/client/api.ts";
import {
  dequeueScore,
  enqueueCourierSettle,
  enqueueScore,
  enqueueShift,
  isTransient,
  NOT_IN_VENUE,
  retryBusy,
  scoreNote,
  type PendingCourierSettle,
  type PendingScore,
  type PendingShift,
  visitsToSend,
} from "../../net/client/progressSync.ts";
import {
  COURIER_NOT_AT_PICKUP,
  type ServerProgress,
} from "../../net/progress.ts";
import { prizeDesk } from "../ui/state/prizeDesk.ts";
import { notifyScoreLanded } from "../ui/state/weeklyBoardStore.ts";
import { account } from "./account.ts";
import {
  acceptProgressRevision,
  beginProgressRequest,
  shouldAdoptProgress,
} from "./progressRevision.ts";
import { onlineSession } from "./session.ts";

/** Puts the server's XP and title (and, when sent, hobbies and the revision
 * `rev`) into the local save. Every report takes one and calls it with the
 * server's reply, unless the reply is stale or the account changed. */
export type Adopt = (
  server: Pick<ServerProgress, "xp" | "title" | "contracts"> & {
    hobbies?: string[];
    rev?: number;
  },
) => void;

/** Resolves after `ms` milliseconds; the pause between retries. */
const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** The signed-in account whose own save has loaded (only then is the server
 * row ours to write to and the local numbers safe to replace), or null. */
const current = () => {
  const { me, cloudReady } = account.get();
  return me && mayPush(me, cloudReady) ? me.id : null;
};

/** The stand-in failure for a call skipped because the account changed. Status
 * 0 reads as transient, so callers never treat it as a final refusal. */
const SWITCHED = {
  ok: false,
  status: 0,
  error: "account-changed",
} as const;

/** `adopt`, preferring the authoritative server revision and falling back to
 * client request order only when no server revision is present. */
function inOrder(id: string, adopt: Adopt): Adopt {
  const mine = beginProgressRequest();
  return (server) => {
    const rev = "rev" in server ? server.rev : undefined;
    if (shouldAdoptProgress(id, rev, mine)) adopt(server);
  };
}

/**
 * Runs one write for the account that was signed in when it started. If the
 * player switches accounts meanwhile, no further attempt is sent (it would
 * carry the new session's cookie) and the result is not adopted.
 */
async function forAccount<T>(
  id: string,
  call: () => Promise<ApiResult<T>>,
): Promise<ApiResult<T>> {
  return retryBusy(
    () => (current() === id ? call() : Promise.resolve(SWITCHED)),
    sleep,
  );
}

/** Scores that failed with a transient error (offline, 429, 409, 5xx) and are
 * waiting to be retried once the connection or server recovers. Memory only:
 * a reload drops them. */
let pendingScores: PendingScore[] = [];
/** True while `flushScores` runs, so two flushes never overlap. */
let flushingScores = false;

/** Account board actions use the same revision gate as paid activities. */
export async function reportContract(
  action: ContractAction,
  adopt: Adopt,
): Promise<boolean> {
  const session = onlineSession();
  const id = current();
  if (!session || !id) return false;
  const adoptNow = inOrder(id, adopt);
  const result = await forAccount(id, () =>
    session.progress.contractAction(action),
  );
  if (!result.ok || current() !== id) return false;
  adoptNow(result.value);
  return true;
}

/**
 * A finished game: the server grades the score and pays the XP. The prize
 * card that `at` posted shows the server's XP and a note on the daily cap, or
 * on why the score didn't reach the board. Transient failures are queued for
 * retry so the score still reaches the account and weekly board later.
 */
export async function reportScore(
  game: PrizeGame,
  score: number,
  at: number,
  adopt: Adopt,
  contractId?: string,
): Promise<void> {
  const session = onlineSession();
  const id = current();
  if (!session || !id) return;
  const adoptNow = inOrder(id, adopt);
  const result = await forAccount(id, () =>
    session.progress.submitScore(game, score, contractId),
  );
  if (current() !== id) return;
  if (result.ok) {
    adoptNow(result.value);
    notifyScoreLanded();
    if (pendingScores.length > 0) void flushScores(adopt);
  } else if (isTransient(result)) {
    pendingScores = enqueueScore(pendingScores, {
      accountId: id,
      game,
      score,
      ...(contractId ? { contractId } : {}),
    });
  }
  // a newer prize owns the card by now
  if (prizeDesk.get().at !== at) return;
  prizeDesk.set(
    result.ok
      ? { xp: result.value.gained, note: scoreNote(result) }
      : { note: scoreNote(result) },
  );
}

/** Sends queued scores that previously failed transiently. Drops entries for
 * other accounts or final refusals; stops on the next transient failure so
 * remaining scores stay queued. */
export async function flushScores(adopt: Adopt): Promise<void> {
  const session = onlineSession();
  const id = current();
  if (!session || !id || flushingScores || pendingScores.length === 0) return;
  flushingScores = true;
  try {
    while (pendingScores.length > 0) {
      const next = pendingScores[0];
      if (next.accountId !== id) {
        pendingScores = dequeueScore(pendingScores, next);
        continue;
      }
      const adoptNow = inOrder(id, adopt);
      const result = await forAccount(id, () =>
        session.progress.submitScore(next.game, next.score, next.contractId),
      );
      if (current() !== id) return;
      if (result.ok) {
        adoptNow(result.value);
        notifyScoreLanded();
      } else if (isTransient(result)) {
        return;
      }
      pendingScores = dequeueScore(pendingScores, next);
    }
  } finally {
    flushingScores = false;
  }
}

/** `localStorage` key for the queued first visits (a JSON array of room ids). */
const PENDING_VISITS_STORAGE = "daydaze.pendingVisits.v1";

/** Guards stored data: true only for a known room id. */
function isRoomId(v: unknown): v is RoomId {
  return typeof v === "string" && Object.hasOwn(ROOMS, v);
}

/** The stored visit queue; anything unreadable or unknown is dropped. */
function loadUnreported(): Set<RoomId> {
  try {
    const raw = localStorage.getItem(PENDING_VISITS_STORAGE);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter(isRoomId));
  } catch {
    return new Set();
  }
}

/** Persists the queue (removing the key when empty); failures are ignored. */
function saveUnreported(set: ReadonlySet<RoomId>): void {
  try {
    if (set.size === 0) localStorage.removeItem(PENDING_VISITS_STORAGE);
    else localStorage.setItem(PENDING_VISITS_STORAGE, JSON.stringify([...set]));
  } catch {
    // ignore storage failures (e.g. private mode or quota)
  }
}

/** Rooms first entered whose first-visit XP the server hasn't heard of yet:
 * a visit made before sign-in or while offline is sent on a later flush.
 * Persisted in localStorage so a reload before retry succeeds keeps it. */
const unreported = loadUnreported();
/** True while `flushVisits` runs. */
let flushing = false;

/** Remembers a first visit to report on the next flush. */
export function queueVisit(room: RoomId): void {
  unreported.add(room);
  saveUnreported(unreported);
}

/** Sends queued first visits (a walk-in venue's only while `here` is it).
 * Only a final refusal (a place the server doesn't count, or already counted) drops
 * a visit; a dead network, a rate limit or a server error keeps it queued
 * for the next flush. */
export async function flushVisits(adopt: Adopt, here: RoomId): Promise<void> {
  const session = onlineSession();
  const id = current();
  if (!session || !id || flushing) return;
  flushing = true;
  try {
    // a snapshot: a walk-in's visit that isn't ready yet must not hold up the rest
    for (const room of visitsToSend(unreported, here)) {
      const visiting = room;
      const adoptNow = inOrder(id, adopt);
      const result = await forAccount(id, () =>
        session.progress.visit(visiting),
      );
      if (current() !== id) return;
      if (result.ok) adoptNow(result.value);
      // the server hasn't seen the player inside yet: keep it, try the next one
      else if (result.error === NOT_IN_VENUE) continue;
      else if (isTransient(result)) return;
      unreported.delete(room);
      saveUnreported(unreported);
    }
  } finally {
    flushing = false;
  }
}

/** Joining a live city event: the server checks it is on and pays its
 * ladder's XP (Street or Fame) once per occurrence. Paid locally first; a join that can't be sent (the
 * event ends within minutes) is lost and the next save sync drops its claim. */
export async function reportCityEvent(
  event: { kind: CityAttendanceKind; slot: number },
  adopt: Adopt,
): Promise<boolean> {
  const session = onlineSession();
  const id = current();
  if (!session || !id) return false;
  const adoptNow = inOrder(id, adopt);
  const result = await forAccount(id, () =>
    session.progress.joinCityEvent(event.kind, event.slot),
  );
  if (current() !== id || !result.ok) return false;
  adoptNow(result.value);
  return true;
}

/** Club nights already reported ("<account>:<room>:<night>:<end>"), so the
 * 30-second check-in sends each night once. A report that fails for a
 * transient reason is forgotten and goes out again on the next check. */
const nightsReported = new Set<string>();

/** Being at a club while one of its nights is on: the server checks the
 * night is on and pays its Fame XP once per night. Paid locally first; a
 * check-in that can't be sent is retried until the night is over. */
export async function reportEventNights(
  room: RoomId,
  now: number,
  adopt: Adopt,
): Promise<void> {
  const session = onlineSession();
  const id = current();
  if (!session || !id || !mayEnter(room, false)) return;
  const keys = schedule(now)
    .filter((night) => night.on && night.clubs.includes(room))
    .map((night) => `${id}:${room}:${night.id}:${now + night.leftMs}`);
  const fresh = keys.filter((key) => !nightsReported.has(key));
  if (fresh.length === 0) return;
  for (const key of fresh) nightsReported.add(key);
  const adoptNow = inOrder(id, adopt);
  const result = await forAccount(id, () =>
    session.progress.joinEventNight(room),
  );
  // forget the keys first: an account switch mid-request fails as transient
  if (!result.ok && isTransient(result))
    for (const key of fresh) nightsReported.delete(key);
  if (current() === id && result.ok) adoptNow(result.value);
}

/** `localStorage` key for unsent shift settlements (a JSON array). */
const PENDING_SHIFTS_STORAGE = "daydaze.pendingShifts.v1";

/** A fresh random settlement id (`s_` + 16 random bytes, base64url) that
 * makes a retried shift idempotent on the server. */
function newShiftSettlementId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `s_${btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "")}`;
}

/** Guards stored data: the queued shift must have every field valid. */
function isPendingShift(v: unknown): v is PendingShift {
  if (typeof v !== "object" || v === null) return false;
  const f = new Map<string, unknown>(Object.entries(v));
  const accountId = f.get("accountId");
  const settlementId = f.get("settlementId");
  const job = f.get("job");
  const right = f.get("right");
  const tips = f.get("tips");
  return (
    typeof accountId === "string" &&
    accountId.length > 0 &&
    isShiftSettlementId(settlementId) &&
    isJob(job) &&
    isValidShiftResult(right, tips)
  );
}

/** The stored shift queue with bad entries dropped; null when storage cannot
 * be read at all (the caller then keeps its in-memory copy). */
function loadPendingShifts(): PendingShift[] | null {
  try {
    const raw = localStorage.getItem(PENDING_SHIFTS_STORAGE);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isPendingShift) : [];
  } catch {
    return null;
  }
}

/** Persists the queue; false when the write failed. */
function savePendingShifts(queue: readonly PendingShift[]): boolean {
  try {
    if (queue.length === 0) localStorage.removeItem(PENDING_SHIFTS_STORAGE);
    else localStorage.setItem(PENDING_SHIFTS_STORAGE, JSON.stringify(queue));
    return true;
  } catch {
    return false;
  }
}

/** Map key for a settlement; the NUL separator cannot occur in either id. */
const shiftKey = (accountId: string, settlementId: string) =>
  `${accountId}\0${settlementId}`;

/** The in-memory shift queue, mirrored to storage on every change. */
let pendingShifts: PendingShift[] = loadPendingShifts() ?? [];
/** Mutations whose storage write failed; re-applied on every reload so a
 * readable but non-writable store cannot lose them. */
const unsavedShiftUpserts = new Map<string, PendingShift>();
const unsavedShiftDeletes = new Set<string>();
/** True while `flushShifts` runs. */
let flushingShifts = false;

/** One change to the shift queue. */
type ShiftMutation =
  | { kind: "upsert"; entry: PendingShift }
  | { kind: "delete"; accountId: string; settlementId: string };

/** Merges stored entries with any local mutations whose write failed, so a
 * readable but non-writable storage cannot roll back unsaved settlements. */
function loadAndMergeShifts(): PendingShift[] {
  const stored = loadPendingShifts();
  let merged = stored ?? [...pendingShifts];
  if (unsavedShiftDeletes.size > 0)
    merged = merged.filter(
      (entry) =>
        !unsavedShiftDeletes.has(shiftKey(entry.accountId, entry.settlementId)),
    );
  for (const entry of unsavedShiftUpserts.values())
    merged = enqueueShift(merged, entry);
  pendingShifts = merged;
  return merged;
}

/** Coordinates synchronous queue read-modify-write mutations across tabs via
 * Web Locks when available; falls back cleanly in restricted sandboxes. */
async function withShiftQueueLock<T>(run: () => T): Promise<T> {
  const locks =
    typeof navigator === "object" && navigator !== null
      ? navigator.locks
      : undefined;
  if (typeof locks?.request !== "function") return run();
  let ran = false;
  try {
    return await locks.request(PENDING_SHIFTS_STORAGE, () => {
      ran = true;
      return run();
    });
  } catch (error) {
    if (ran) throw error;
    return run();
  }
}

/** Reloads, merges unsaved local mutations, applies `mutation`, and
 * persists, under the cross-tab lock when the browser has one. Failed writes stay tracked in memory so later reloads preserve them. */
function mutatePendingShifts(mutation: ShiftMutation): Promise<PendingShift[]> {
  return withShiftQueueLock(() => {
    const latest = loadAndMergeShifts();
    const next =
      mutation.kind === "upsert"
        ? enqueueShift(latest, mutation.entry)
        : withoutShiftSettlement(
            latest,
            mutation.accountId,
            mutation.settlementId,
          );
    pendingShifts = next;
    if (savePendingShifts(next)) {
      unsavedShiftUpserts.clear();
      unsavedShiftDeletes.clear();
    } else if (mutation.kind === "upsert") {
      const key = shiftKey(
        mutation.entry.accountId,
        mutation.entry.settlementId,
      );
      unsavedShiftDeletes.delete(key);
      unsavedShiftUpserts.set(key, mutation.entry);
    } else {
      const key = shiftKey(mutation.accountId, mutation.settlementId);
      unsavedShiftUpserts.delete(key);
      unsavedShiftDeletes.add(key);
    }
    return next;
  });
}

/** The queue minus one settlement. */
function withoutShiftSettlement(
  queue: readonly PendingShift[],
  accountId: string,
  settlementId: string,
): PendingShift[] {
  return queue.filter(
    (entry) =>
      !(entry.accountId === accountId && entry.settlementId === settlementId),
  );
}

/** A finished shift: the server judges the result, pays the job-ladder XP (half
 * past the day's third shift) and deduplicates by account-scoped settlementId.
 * Persisted before sending and retained across reloads, failed writes, parallel
 * tabs, and shift-cooldown responses until a definitive reply arrives. */
export async function reportShift(
  job: Job,
  result: ShiftResult,
  adopt: Adopt,
  settlementId?: string,
): Promise<void> {
  const session = onlineSession();
  const id = current();
  if (!session || !id) return;
  const sid = settlementId ?? newShiftSettlementId();
  if (
    !isShiftSettlementId(sid) ||
    !isValidShiftResult(result.right, result.tips)
  )
    return;
  await mutatePendingShifts({
    kind: "upsert",
    entry: {
      accountId: id,
      settlementId: sid,
      job,
      right: result.right,
      tips: result.tips,
    },
  });
  const adoptNow = inOrder(id, adopt);
  const reply = await forAccount(id, () =>
    session.progress.finishShift(job, result.right, result.tips, sid),
  );
  if (current() !== id) return;
  if (reply.ok) {
    adoptNow(reply.value);
    const remaining = await mutatePendingShifts({
      kind: "delete",
      accountId: id,
      settlementId: sid,
    });
    if (remaining.some((entry) => entry.accountId === id))
      void flushShifts(adopt);
  } else if (!isTransient(reply)) {
    await mutatePendingShifts({
      kind: "delete",
      accountId: id,
      settlementId: sid,
    });
  }
}

/** Retries persisted shift settlements for the currently signed-in account.
 * Stops on the next transient failure (including shift-cooldown) so remaining
 * shifts stay queued without wasting requests. */
export async function flushShifts(adopt: Adopt): Promise<void> {
  const session = onlineSession();
  const id = current();
  if (!session || !id || flushingShifts) return;
  const snapshot = (await withShiftQueueLock(loadAndMergeShifts)).filter(
    (entry) => entry.accountId === id,
  );
  if (snapshot.length === 0) return;
  flushingShifts = true;
  try {
    for (const next of snapshot) {
      const adoptNow = inOrder(id, adopt);
      const reply = await forAccount(id, () =>
        session.progress.finishShift(
          next.job,
          next.right,
          next.tips,
          next.settlementId,
        ),
      );
      if (current() !== id) return;
      if (reply.ok) adoptNow(reply.value);
      else if (isTransient(reply)) return;
      await mutatePendingShifts({
        kind: "delete",
        accountId: next.accountId,
        settlementId: next.settlementId,
      });
    }
  } finally {
    flushingShifts = false;
  }
}

/** An item lifted from a shop counter: the server checks the counter sells
 * it, pays the Street XP once per item and refuses a repeat. Paid locally
 * first; a lift that can't be sent is lost and the next save sync drops its
 * XP. Not retried: the claim is once per item, so a resend pays nothing. */
export async function reportLift(
  item: string,
  store: string,
  adopt: Adopt,
): Promise<void> {
  const session = onlineSession();
  const id = current();
  if (!session || !id) return;
  const adoptNow = inOrder(id, adopt);
  const reply = await forAccount(id, () => session.progress.lift(item, store));
  if (current() === id && reply.ok) adoptNow(reply.value);
}

/** `localStorage` key for unsent courier settlements (a JSON array). */
const PENDING_COURIER_STORAGE = "daydaze.pendingCourier.v1";

/** Guards stored data: every field of a queued settlement must be valid
 * (health is an integer 0 to 100). */
function isPendingCourierSettle(v: unknown): v is PendingCourierSettle {
  if (typeof v !== "object" || v === null) return false;
  const f = new Map<string, unknown>(Object.entries(v));
  const accountId = f.get("accountId");
  const claimId = f.get("claimId");
  const outcome = f.get("outcome");
  const health = f.get("health");
  return (
    typeof accountId === "string" &&
    accountId.length > 0 &&
    isCourierClaimId(claimId) &&
    isCourierResult(outcome) &&
    typeof health === "number" &&
    Number.isInteger(health) &&
    health >= 0 &&
    health <= 100
  );
}

/** The stored settlement queue, bad entries dropped; null if unreadable. */
function loadPendingCourier(): PendingCourierSettle[] | null {
  try {
    const raw = localStorage.getItem(PENDING_COURIER_STORAGE);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isPendingCourierSettle) : [];
  } catch {
    return null;
  }
}

/** Persists the settlement queue; failures are ignored. */
function savePendingCourier(queue: readonly PendingCourierSettle[]): void {
  try {
    if (queue.length === 0) localStorage.removeItem(PENDING_COURIER_STORAGE);
    else localStorage.setItem(PENDING_COURIER_STORAGE, JSON.stringify(queue));
  } catch {
    // ignore storage failures (e.g. private mode or quota)
  }
}

/** Courier settlements waiting for a definitive server reply. */
let pendingCourier: PendingCourierSettle[] = loadPendingCourier() ?? [];
/** True while `flushCourierSettlements` runs. */
let flushingCourier = false;
/** Runs (keyed by their local end time) whose start request is in flight. */
const inFlightCourierStarts = new Set<number>();
/** Runs that ended before their server contract id arrived; settled as soon
 * as it does. */
const finishedBeforeClaim = new Map<
  number,
  { accountId: string; outcome: CourierResult; health: number }
>();

/** Reloads the persisted queue before mutating so concurrent tabs and
 * overlapping enqueue/flush calls do not overwrite each other's entries. */
function updatePendingCourier(
  update: (queue: PendingCourierSettle[]) => PendingCourierSettle[],
): PendingCourierSettle[] {
  const latest = loadPendingCourier() ?? pendingCourier;
  const next = update(latest);
  pendingCourier = next;
  savePendingCourier(next);
  return next;
}

/** The queue minus one claim. */
function withoutCourierClaim(
  queue: readonly PendingCourierSettle[],
  accountId: string,
  claimId: string,
): PendingCourierSettle[] {
  return queue.filter(
    (entry) => !(entry.accountId === accountId && entry.claimId === claimId),
  );
}

/** Pauses (ms) before the first and second retry of a courier start. */
const COURIER_START_RETRY_DELAYS_MS = [250, 750] as const;
/** How long (ms) past a run's local end a queued start is still retried. */
const COURIER_START_GRACE_MS = 30_000;
/** `localStorage` key for courier starts that have not got a contract id. */
const PENDING_COURIER_STARTS_KEY = "daydaze.pendingCourierStarts.v1";

/** A courier run whose start the server has not confirmed. `localEndsAt` (ms
 * since the epoch) identifies the run; `finished` is set if it ended while
 * the start was still queued. */
type PendingCourierStart = {
  accountId: string;
  pickup: number;
  drop: number;
  localEndsAt: number;
  finished?: { outcome: CourierResult; health: number };
};

/** Callbacks to hand a late contract id to the run that asked (memory only,
 * so a reload recovers the contract but not the callback). */
const pendingStartCallbacks = new Map<
  number,
  { accountId: string; onClaim: (endsAt: number, claimId: string) => void }
>();

/** Guards stored data: indexes must be real pickups and drops. */
function isPendingCourierStart(value: unknown): value is PendingCourierStart {
  if (typeof value !== "object" || value === null) return false;
  const f = new Map<string, unknown>(Object.entries(value));
  const accountId = f.get("accountId");
  const pickup = f.get("pickup");
  const drop = f.get("drop");
  const localEndsAt = f.get("localEndsAt");
  const finished = f.get("finished");
  if (
    typeof accountId !== "string" ||
    accountId.length === 0 ||
    typeof pickup !== "number" ||
    !Number.isInteger(pickup) ||
    pickup < 0 ||
    pickup >= COURIER_PICKUPS.length ||
    typeof drop !== "number" ||
    !Number.isInteger(drop) ||
    drop < 0 ||
    drop >= COURIER_DROPS.length ||
    typeof localEndsAt !== "number" ||
    !Number.isSafeInteger(localEndsAt) ||
    localEndsAt <= 0
  )
    return false;
  if (finished === undefined) return true;
  if (typeof finished !== "object" || finished === null) return false;
  const fin = new Map<string, unknown>(Object.entries(finished));
  const outcome = fin.get("outcome");
  const health = fin.get("health");
  return (
    isCourierResult(outcome) &&
    typeof health === "number" &&
    Number.isInteger(health) &&
    health >= 0 &&
    health <= 100
  );
}

/** The stored start queue, bad entries dropped; null if unreadable. */
function loadPendingCourierStarts(): PendingCourierStart[] | null {
  try {
    const raw = localStorage.getItem(PENDING_COURIER_STARTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isPendingCourierStart) : [];
  } catch {
    return null;
  }
}

/** Persists the start queue; failures are ignored. */
function savePendingCourierStarts(queue: readonly PendingCourierStart[]): void {
  try {
    if (queue.length === 0) localStorage.removeItem(PENDING_COURIER_STARTS_KEY);
    else
      localStorage.setItem(PENDING_COURIER_STARTS_KEY, JSON.stringify(queue));
  } catch {
    // ignore storage failures (e.g. private mode or quota)
  }
}

/** The in-memory start queue, mirrored to storage. */
let pendingCourierStarts: PendingCourierStart[] =
  loadPendingCourierStarts() ?? [];

/** Reloads the stored queue (other tabs), applies `change`, and saves. */
function updatePendingCourierStarts(
  change: (queue: PendingCourierStart[]) => PendingCourierStart[],
): PendingCourierStart[] {
  const base = loadPendingCourierStarts() ?? pendingCourierStarts;
  const next = change(base);
  pendingCourierStarts = next;
  savePendingCourierStarts(next);
  return next;
}

/** The queue minus the run that ends at `localEndsAt`. */
function withoutCourierStart(
  queue: readonly PendingCourierStart[],
  accountId: string,
  localEndsAt: number,
): PendingCourierStart[] {
  return queue.filter(
    (entry) =>
      !(entry.accountId === accountId && entry.localEndsAt === localEndsAt),
  );
}

/** A start failure worth retrying: transient, or the server has not yet seen
 * the player at the pickup (409). */
function isRecoverableCourierStartError(result: {
  ok: false;
  status: number;
  error: string;
}): boolean {
  return (
    isTransient(result) ||
    (result.status === 409 && result.error === COURIER_NOT_AT_PICKUP)
  );
}

/** Requests a server-issued contract id for a newly accepted courier run.
 * Retries recoverable errors (`not-at-pickup`, transient failures) with backoff
 * and persists the start if it still has not landed so a later flush recovers it. */
export async function startCourierContract(
  pickup: number,
  drop: number,
  localEndsAt: number,
  onClaim: (endsAt: number, claimId: string) => void,
  adopt: Adopt,
): Promise<void> {
  const session = onlineSession();
  const id = current();
  if (!session || !id) return;
  inFlightCourierStarts.add(localEndsAt);
  try {
    let reply = await forAccount(id, () =>
      session.progress.startCourier(pickup, drop),
    );
    for (const delay of COURIER_START_RETRY_DELAYS_MS) {
      if (
        reply.ok ||
        current() !== id ||
        !isRecoverableCourierStartError(reply)
      )
        break;
      await sleep(delay);
      reply = await forAccount(id, () =>
        session.progress.startCourier(pickup, drop),
      );
    }
    if (current() !== id) return;
    if (!reply.ok) {
      if (isRecoverableCourierStartError(reply)) {
        const early = finishedBeforeClaim.get(localEndsAt);
        const finished =
          early && early.accountId === id
            ? { outcome: early.outcome, health: early.health }
            : undefined;
        updatePendingCourierStarts((queue) => [
          ...withoutCourierStart(queue, id, localEndsAt),
          {
            accountId: id,
            pickup,
            drop,
            localEndsAt,
            ...(finished && { finished }),
          },
        ]);
        if (!finished)
          pendingStartCallbacks.set(localEndsAt, { accountId: id, onClaim });
      }
      return;
    }
    updatePendingCourierStarts((queue) =>
      withoutCourierStart(queue, id, localEndsAt),
    );
    pendingStartCallbacks.delete(localEndsAt);
    const claimId = reply.value.id;
    const early = finishedBeforeClaim.get(localEndsAt);
    if (early && early.accountId === id) {
      finishedBeforeClaim.delete(localEndsAt);
      await reportCourierSettle(claimId, early.outcome, early.health, adopt);
      return;
    }
    onClaim(localEndsAt, claimId);
  } finally {
    inFlightCourierStarts.delete(localEndsAt);
    finishedBeforeClaim.delete(localEndsAt);
  }
}

/** Retries persisted courier contract starts for the signed-in account. Drops
 * starts more than `COURIER_START_GRACE_MS` past their end, and final refusals;
 * a recovered start settles at once if the run already finished. */
export async function flushCourierStarts(adopt: Adopt): Promise<void> {
  const session = onlineSession();
  const id = current();
  if (!session || !id) return;
  const now = Date.now();
  const base = loadPendingCourierStarts() ?? pendingCourierStarts;
  const fresh = base.filter(
    (entry) => now <= entry.localEndsAt + COURIER_START_GRACE_MS,
  );
  if (fresh.length !== base.length) updatePendingCourierStarts(() => fresh);
  const snapshot = fresh.filter((entry) => entry.accountId === id);
  for (const entry of snapshot) {
    const reply = await forAccount(id, () =>
      session.progress.startCourier(entry.pickup, entry.drop),
    );
    if (current() !== id) return;
    if (!reply.ok) {
      if (isRecoverableCourierStartError(reply)) continue;
      updatePendingCourierStarts((queue) =>
        withoutCourierStart(queue, id, entry.localEndsAt),
      );
      pendingStartCallbacks.delete(entry.localEndsAt);
      continue;
    }
    const latest = (loadPendingCourierStarts() ?? pendingCourierStarts).find(
      (item) => item.accountId === id && item.localEndsAt === entry.localEndsAt,
    );
    updatePendingCourierStarts((queue) =>
      withoutCourierStart(queue, id, entry.localEndsAt),
    );
    const callback = pendingStartCallbacks.get(entry.localEndsAt);
    pendingStartCallbacks.delete(entry.localEndsAt);
    const claimId = reply.value.id;
    const finished = latest?.finished ?? entry.finished;
    if (finished) {
      await reportCourierSettle(
        claimId,
        finished.outcome,
        finished.health,
        adopt,
      );
    } else if (callback?.accountId === id) {
      callback.onClaim(entry.localEndsAt, claimId);
    }
  }
}

/** Settles a server-issued courier contract for Street XP. The settlement is
 * persisted before sending and removed only after a definitive response, so
 * reloads or transient failures stay recoverable and idempotent. */
export async function reportCourierSettle(
  claimId: string,
  outcome: CourierResult,
  health: number,
  adopt: Adopt,
): Promise<void> {
  const session = onlineSession();
  const id = current();
  if (!session || !id || !isCourierClaimId(claimId)) return;
  updatePendingCourier((queue) =>
    enqueueCourierSettle(queue, { accountId: id, claimId, outcome, health }),
  );
  const adoptNow = inOrder(id, adopt);
  const reply = await forAccount(id, () =>
    session.progress.settleCourier(claimId, outcome, health),
  );
  if (current() !== id) return;
  if (reply.ok) {
    adoptNow(reply.value);
    const remaining = updatePendingCourier((queue) =>
      withoutCourierClaim(queue, id, claimId),
    );
    if (remaining.some((entry) => entry.accountId === id))
      void flushCourierSettlements(adopt);
  } else if (!isTransient(reply)) {
    updatePendingCourier((queue) => withoutCourierClaim(queue, id, claimId));
  }
}

/** Reports the end of a courier run. With no contract id yet it parks the
 * result (in memory while the start is in flight, in the queue if the start is
 * queued) to settle when the id arrives; with none of those it does nothing. */
export function reportCourierFinish(
  localEndsAt: number,
  claimId: string | undefined,
  outcome: CourierResult,
  health: number,
  adopt: Adopt,
): void {
  if (claimId) {
    void reportCourierSettle(claimId, outcome, health, adopt);
    return;
  }
  const id = current();
  if (!id) return;
  if (inFlightCourierStarts.has(localEndsAt)) {
    finishedBeforeClaim.set(localEndsAt, { accountId: id, outcome, health });
    return;
  }
  const hasQueuedStart = (
    loadPendingCourierStarts() ?? pendingCourierStarts
  ).some(
    (entry) => entry.accountId === id && entry.localEndsAt === localEndsAt,
  );
  if (hasQueuedStart) {
    updatePendingCourierStarts((queue) =>
      queue.map((entry) =>
        entry.accountId === id && entry.localEndsAt === localEndsAt
          ? { ...entry, finished: { outcome, health } }
          : entry,
      ),
    );
    pendingStartCallbacks.delete(localEndsAt);
  }
}

/** Retries persisted courier starts, then settlements, for the currently
 * signed-in account. The settlements stop at the first transient failure. */
export async function flushCourierSettlements(adopt: Adopt): Promise<void> {
  const session = onlineSession();
  const id = current();
  if (!session || !id || flushingCourier) return;
  flushingCourier = true;
  try {
    await flushCourierStarts(adopt);
    pendingCourier = loadPendingCourier() ?? pendingCourier;
    const snapshot = pendingCourier.filter((entry) => entry.accountId === id);
    if (snapshot.length === 0) return;
    for (const next of snapshot) {
      const adoptNow = inOrder(id, adopt);
      const reply = await forAccount(id, () =>
        session.progress.settleCourier(next.claimId, next.outcome, next.health),
      );
      if (current() !== id) return;
      if (reply.ok) adoptNow(reply.value);
      else if (isTransient(reply)) return;
      updatePendingCourier((queue) =>
        withoutCourierClaim(queue, next.accountId, next.claimId),
      );
    }
  } finally {
    flushingCourier = false;
  }
}

/** Counts title picks, so a retry of one that a newer pick replaced is
 * never sent (it would overwrite the newer title on the server). */
let latestTitle = 0;

/** A title picked on the name tag. A refusal (the server's XP hasn't earned
 * it) falls back to the server's own title. */
export async function reportTitle(
  title: string | null,
  adopt: Adopt,
): Promise<void> {
  const session = onlineSession();
  const id = current();
  if (!session || !id) return;
  const mine = ++latestTitle;
  const result = await forAccount(id, () =>
    mine === latestTitle
      ? session.progress.setTitle(title)
      : Promise.resolve(SWITCHED),
  );
  if (current() !== id || mine !== latestTitle) return;
  if (result.ok) {
    if (acceptProgressRevision(id, result.value.rev)) adopt(result.value);
    return;
  }
  if (result.status !== 422) return;
  const own = await forAccount(id, () => session.progress.progress());
  if (
    own.ok &&
    current() === id &&
    mine === latestTitle &&
    acceptProgressRevision(id, own.value.rev)
  )
    adopt(own.value);
}
