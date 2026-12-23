// Reports what an account earns to the server, which owns its XP and title.
// The local save is paid first, so the game works offline and a failed call
// never loses the result; a reply then replaces the local XP and title with
// the server's. Guests never call (their progress stays on the device).
import type { CityEvent } from "../../game/city/cityEvents.ts";
import { mayEnter } from "../../game/age.ts";
import { schedule } from "../../game/events.ts";
import type { PrizeGame } from "../../game/prizes.ts";
import { ROOMS, type RoomId } from "../../game/rooms.ts";
import type { Job, ShiftResult } from "../../game/shifts.ts";
import { mayPush } from "../../net/client/saveSync.ts";
import type { ApiResult } from "../../net/client/api.ts";
import {
  createProgressRevisionGate,
  dequeueScore,
  enqueueScore,
  isTransient,
  NOT_IN_VENUE,
  retryBusy,
  scoreNote,
  type PendingScore,
  visitsToSend,
} from "../../net/client/progressSync.ts";
import type { ServerProgress } from "../../net/progress.ts";
import { prizeDesk } from "../ui/prizeDesk.ts";
import { notifyScoreLanded } from "../ui/weeklyBoardStore.ts";
import { account } from "./account.ts";
import { onlineSession } from "./session.ts";

/** Puts the server's XP and title into the local save. */
export type Adopt = (
  server: Pick<ServerProgress, "xp" | "title"> & { rev?: number },
) => void;

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** The signed-in account whose own save has loaded (only then is the server
 * row ours to write to and the local numbers safe to replace), or null. */
const current = () => {
  const { me, cloudReady } = account.get();
  return me && mayPush(me, cloudReady) ? me.id : null;
};

const SWITCHED = {
  ok: false,
  status: 0,
  error: "account-changed",
} as const;

/** Counts progress writes as they start, and the newest whose reply was
 * adopted: replies carry absolute totals, so one that comes back after a
 * later write's reply (a visit and a city join in flight together) would
 * lower the XP again. */
let started = 0;
let adopted = 0;
const revisionGate = createProgressRevisionGate();

/** Records a committed server progress revision; false when older than already adopted. */
export function acceptProgressRevision(
  accountId: string,
  rev: number | undefined,
): boolean {
  return revisionGate.accept(accountId, rev);
}

/** Clears adopted revision state when switching accounts or logging out. */
export function resetProgressRevision(accountId: string | null = null): void {
  revisionGate.reset(accountId);
  started = 0;
  adopted = 0;
}

/** `adopt`, preferring the authoritative server revision and falling back to
 * client request order only when no server revision is present. */
function inOrder(id: string, adopt: Adopt): Adopt {
  const mine = ++started;
  return (server) => {
    const rev = "rev" in server ? server.rev : undefined;
    if (rev !== undefined) {
      if (!revisionGate.accept(id, rev)) return;
      adopted = Math.max(adopted, mine);
      adopt(server);
      return;
    }
    if (revisionGate.currentRev() !== null || mine < adopted) return;
    adopted = mine;
    adopt(server);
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
 * waiting to be retried once the connection or server recovers. */
let pendingScores: PendingScore[] = [];
let flushingScores = false;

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
): Promise<void> {
  const session = onlineSession();
  const id = current();
  if (!session || !id) return;
  const adoptNow = inOrder(id, adopt);
  const result = await forAccount(id, () =>
    session.progress.submitScore(game, score),
  );
  if (current() !== id) return;
  if (result.ok) {
    adoptNow(result.value);
    notifyScoreLanded();
    if (pendingScores.length > 0) void flushScores(adopt);
  } else if (isTransient(result)) {
    pendingScores = enqueueScore(pendingScores, { accountId: id, game, score });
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
        session.progress.submitScore(next.game, next.score),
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

const PENDING_VISITS_STORAGE = "daydaze.pendingVisits.v1";

function isRoomId(v: unknown): v is RoomId {
  return typeof v === "string" && Object.hasOwn(ROOMS, v);
}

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
let flushing = false;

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
      // the server hasn't seen her inside yet: keep it, try the next one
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
  event: Pick<CityEvent, "kind" | "slot">,
  adopt: Adopt,
): Promise<void> {
  const session = onlineSession();
  const id = current();
  if (!session || !id) return;
  const adoptNow = inOrder(id, adopt);
  const result = await forAccount(id, () =>
    session.progress.joinCityEvent(event.kind, event.slot),
  );
  if (current() === id && result.ok) adoptNow(result.value);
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

/** A finished shift: the server judges the result, pays the job-ladder XP (half
 * past the day's third shift) and spaces shifts apart. Paid locally first; a
 * shift that can't be sent is lost and the next save sync drops its XP. Not
 * retried: a second send of the same shift would be refused as too soon, or
 * pay a shift that wasn't worked. */
export async function reportShift(
  job: Job,
  result: ShiftResult,
  adopt: Adopt,
): Promise<void> {
  const session = onlineSession();
  const id = current();
  if (!session || !id) return;
  const adoptNow = inOrder(id, adopt);
  const reply = await forAccount(id, () =>
    session.progress.finishShift(job, result.right, result.tips),
  );
  if (current() === id && reply.ok) adoptNow(reply.value);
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
