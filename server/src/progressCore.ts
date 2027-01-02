// The server's rules for progress: who earned how much XP and where. The
// client reports what happened (a score, a place); the server grades it with
// the same pure rules the game uses, caps what a day can pay, and keeps the
// numbers that feed the weekly boards. Pure: the D1 adapter lives in
// progressStore.ts.

import {
  cleanAchievementIds,
  verifiedAchievementStats,
  verifiedAchievementReward,
} from "../../src/game/economy/achievementProgress.ts";
import { mayEnter } from "../../src/game/core/age.ts";
import {
  cleanChallenges,
  completeChallenge,
  dayOf,
  weekOf,
  weekStartMs,
  type ChallengeSave,
} from "../../src/game/economy/challenges.ts";
// Re-exported so the store and Worker share one definition of a leaderboard week.
export { weekOf, weekStartMs };
import { schedule, type ClubNight } from "../../src/game/events/events.ts";
import {
  cleanShifts,
  isJob,
  isShiftSettlementId,
  isValidShiftResult,
  NO_SHIFTS,
  settleShift,
  type Job,
  type ShiftResult,
  type ShiftsSave,
} from "../../src/game/economy/shifts.ts";
import { visit } from "../../src/game/economy/collections.ts";
import { liftable } from "../../src/game/crime/lift.ts";
import { shopItem } from "../../src/game/economy/shop.ts";
import {
  beats,
  cleanBests,
  isPrizeGame,
  PRIZE_TABLES,
  prizeFor,
  type Bests,
  type PrizeGame,
} from "../../src/game/economy/prizes.ts";
import {
  COURIER_DROPS,
  COURIER_PICKUPS,
  DROP_REACH,
  PICKUP_REACH,
  courierXpForHealth,
  isCourierClaimId,
  isCourierResult,
  validCourierRoute,
  type CourierResult,
} from "../../src/game/city/events/courier.ts";
import {
  CAR_MEET_XP,
  CITY_ATTENDANCE_KINDS,
  CITY_EVENT_LADDER,
  CITY_EVENT_XP,
  type CityAttendanceKind,
  type CityEventKind,
} from "../../src/game/city/events/cityEventKinds.ts";
import {
  JOIN_RADIUS,
  cityEventAt,
} from "../../src/game/city/events/cityEvents.ts";
import { canAttendMeet, meetAt } from "../../src/game/city/traffic/carMeets.ts";
import type { ParkedCar } from "../../src/game/city/traffic/drive.ts";
import { isOffFootAction } from "../../src/game/social/peerAction.ts";
import { isWalkInVenue } from "../../src/game/city/buildings/walkIns.ts";
import { isRoomId, type RoomId } from "../../src/game/rooms.ts";
import {
  CHALLENGE_XP,
  EVENT_NIGHT_XP,
  GAME_LADDERS,
  LIFT_XP,
  prizeXp,
} from "../../src/game/progression/activities.ts";
import {
  addXp,
  cleanCityClaims,
  cleanEventClaims,
  cleanProgression,
  LADDERS,
  selectTitle,
  type Ladder,
  type Progression,
} from "../../src/game/progression/progression.ts";
import {
  cleanHobbyClaims,
  earnedHobbyMilestones,
} from "../../src/game/progression/hobbyMilestones.ts";
import type { SaveV1 } from "../../src/game/save.ts";
import type { PayGrade } from "../../src/game/economy/wallet.ts";

/**
 * Most XP finished games pay in one UTC day. About twenty minutes of
 * non-stop S grades, so play is never throttled but a script is.
 */
export const DAILY_XP_CAP = 5000;
/** Street XP for the first visit to a place; matches the client's reward. */
export const VISIT_XP = 30;
/**
 * Seconds after a city event ends that a join still counts: the request
 * crosses the network and may be retried, so the server's clock can be past
 * the end by the time it lands. Club-night check-ins get the same allowance.
 */
export const CITY_JOIN_GRACE = 30;
/**
 * Grace window (ms) past a courier contract's expiry for network latency and
 * retries of a delivery that completed on time.
 */
export const COURIER_SETTLE_GRACE_MS = CITY_JOIN_GRACE * 1000;
/**
 * Meters past `PICKUP_REACH` / `DROP_REACH` allowed for movement between the
 * client's click or arrival and the server's accepted WebSocket position.
 */
export const COURIER_OBSERVE_SLACK = 20;
/**
 * Least time (ms) between two shifts the server will pay. A shift is eight
 * tickets, each a cup built by hand, so none honestly ends sooner than this
 * after the last (with room for network jitter). It also keeps a replayed
 * request, or a script, from paying a shift a second.
 */
export const SHIFT_GAP_MS = 10_000;
/** Most lifted item ids kept per account (the catalog is far smaller). */
const MAX_LIFTED = 200;
/** A score past this many times the S bar is a forgery, not a good run. */
const PLAUSIBLE_FACTOR = 10;

/** Everything the server keeps for one account's progress. */
export type ProgressState = {
  xp: Record<Ladder, number>;
  /** "<ladder>:<rank>", or null for none. */
  title: string | null;
  visited: RoomId[];
  /** The last city event of each kind joined (its slot), one claim per kind. */
  city: Progression["city"];
  /** The end (ms) of the last club night attended, per night id. */
  events: Progression["events"];
  /** Today's daily challenges already reached (challenges.ts). */
  challenges: ChallengeSave;
  /** Shifts worked (shifts.ts): today's count sets full or half pay. */
  shifts: ShiftsSave;
  /** When (ms, server clock) the last shift was paid; see SHIFT_GAP_MS. */
  shiftAt: number;
  /** Item ids already lifted (crime/lift.ts); each pays its XP once. */
  lifted: string[];
  /** Paid hobby milestones, independently of the client save. */
  hobbies: string[];
  /** Claimed achievement bonuses, separate from client cosmetic badges. */
  achievementClaims?: string[];
  /** All-time bests, which decide the personal-best bonus. */
  bests: Bests;
  /** The UTC day (challenges.ts `dayOf`) that `dayXp` counts. */
  day: number;
  /** Score XP paid on `day`, against DAILY_XP_CAP. */
  dayXp: number;
};

/** A new account's progress: zero XP everywhere, no day counted yet. */
export function freshState(): ProgressState {
  return {
    xp: { street: 0, fame: 0, hustle: 0 },
    title: null,
    visited: [],
    city: {},
    events: {},
    challenges: { day: 0, done: [] },
    shifts: NO_SHIFTS,
    shiftAt: 0,
    lifted: [],
    hobbies: [],
    bests: {},
    day: 0,
    dayXp: 0,
  };
}

/**
 * Whether a score could come from real play: finite, and not better than the
 * game's best grade bar by a wide margin (or, for lower-is-better games, not
 * below half the bar). shortcut: a forged score inside these bounds still
 * lands; the real fix is simulating the game on the server.
 */
export function isPlausibleScore(game: PrizeGame, score: number): boolean {
  if (!Number.isFinite(score) || Math.abs(score) >= 1e7) return false;
  if (game === "crafting")
    return Number.isInteger(score) && score >= 70 && score <= 100;
  if (game === "home-cooking")
    return score >= 0 && score <= 100 && score % 25 === 0;
  if (game === "pet-show")
    return Number.isInteger(score) && score >= 0 && score <= 100;
  const { grades, lower } = PRIZE_TABLES[game];
  const [top] = grades;
  if (!lower) return score >= 0 && score <= top * PLAUSIBLE_FACTOR;
  // Places and times can't reach zero; strokes against par can go negative.
  return score >= (top > 0 ? top / 2 : top - 8);
}

/** What a finished game paid. */
export type ScoreResult = {
  state: ProgressState;
  grade: PayGrade;
  ladder: Ladder;
  /** XP actually added, after the daily cap. */
  xp: number;
  /** A new all-time personal best. */
  best: boolean;
  /** The daily cap cut the award short (possibly to nothing). */
  capped: boolean;
};

/**
 * Adds XP on one ladder through the shared `addXp` rules and reports how much
 * was actually added (the ladder tops out). No daily cap here; see payCapped.
 */
function withXp(
  state: ProgressState,
  ladder: Ladder,
  xp: number,
): { state: ProgressState; xp: number } {
  const before = state.xp[ladder];
  const progression: Progression = { ...cleanProgression(null), xp: state.xp };
  const next = addXp(progression, ladder, xp).progression.xp;
  return { state: { ...state, xp: next }, xp: next[ladder] - before };
}

/**
 * Pays `owed` XP on a ladder under the day's cap and counts it against the
 * cap. `now` was read before the state was loaded, so the day never steps
 * backward.
 */
function payCapped(
  state: ProgressState,
  ladder: Ladder,
  owed: number,
  now: number,
): { state: ProgressState; xp: number } {
  const day = Math.max(dayOf(now), state.day);
  const paidToday = state.day === day ? state.dayXp : 0;
  const paid = withXp(state, ladder, Math.min(owed, DAILY_XP_CAP - paidToday));
  return {
    state: { ...paid.state, day, dayXp: paidToday + paid.xp },
    xp: paid.xp,
  };
}

/** Verifies a claimed milestone against account-owned evidence. Replays return
 * the committed receipt with no further XP, even after a lost response. */
export function applyAchievementClaim(state: ProgressState, id: string) {
  const reward = verifiedAchievementReward(
    verifiedAchievementStats(state.bests, state.visited),
    id,
  );
  if (!reward) return null;
  if (state.achievementClaims?.includes(id))
    return { state, ladder: reward.ladder, xp: 0 };
  const paid = withXp(state, reward.ladder, reward.xp);
  return {
    ...paid,
    ladder: reward.ladder,
    state: {
      ...paid.state,
      achievementClaims: [...(state.achievementClaims ?? []), id],
    },
  };
}

/** Grades a score and pays it, or null when the score is implausible. */
export function applyScore(
  state: ProgressState,
  game: PrizeGame,
  score: number,
  now: number,
): ScoreResult | null {
  if (!isPlausibleScore(game, score)) return null;
  const prize = prizeFor(game, score, state.bests[game]);
  const day = Math.max(dayOf(now), state.day);
  // the daily challenge's bonus is on top of the prize, once per game a day
  // a save seeded after midnight can hold tomorrow's challenges: keep them
  const daily =
    state.challenges.day > day
      ? { save: state.challenges, coins: 0 }
      : completeChallenge(state.challenges, day, game, score);
  // Client-computed outfit/battle scores are easily forged, so they record
  // the best and daily challenge without paying Fame XP.
  const owed =
    game === "fit-check" || game === "dance-battle" || game === "dance-duet"
      ? 0
      : prizeXp(prize.grade, prize.best) + (daily.coins > 0 ? CHALLENGE_XP : 0);
  const ladder = GAME_LADDERS[game];
  const paid = payCapped(state, ladder, owed, now);
  return {
    state: {
      ...paid.state,
      bests: prize.best ? { ...state.bests, [game]: score } : state.bests,
      challenges: daily.save,
    },
    grade: prize.grade,
    ladder,
    xp: paid.xp,
    best: prize.best,
    capped: paid.xp < owed,
  };
}

/**
 * Whether a visit claim may be applied. A walk-in venue has no room of its
 * own to join, so its visit counts only while the server's presence says the
 * player stands inside it (`present`, from the accepted position); any other
 * place is claimed as before (#668).
 */
export function visitVerified(room: RoomId, present: RoomId | undefined) {
  return !isWalkInVenue(room) || present === room;
}

/** The first visit to an album place pays Street XP; anything else nothing. */
export function applyVisit(
  state: ProgressState,
  room: RoomId,
): { state: ProgressState; ladder: Ladder; xp: number } {
  // 18+ servers don't exist yet, so adult rooms pay nothing.
  const visited = mayEnter(room, false) ? visit(state.visited, room) : [];
  if (visited.length <= state.visited.length)
    return { state, ladder: "street", xp: 0 };
  const paid = withXp({ ...state, visited }, "street", VISIT_XP);
  return { ...paid, ladder: "street" };
}

/**
 * Joining a city event pays its XP (the kind's ladder) once per occurrence, and only while
 * that occurrence is live on the shared clock (or just ended, see
 * CITY_JOIN_GRACE). Anything else, including a slot at or below the last one
 * claimed, pays nothing and returns the state unchanged. Where the player
 * stands is the route's job (`cityEventReachable`, #950).
 */
export function applyCityEvent(
  state: ProgressState,
  kind: CityAttendanceKind,
  slot: number,
  now: number,
): { state: ProgressState; ladder: Ladder; xp: number } {
  if (kind === "car-meet") {
    if (!activeCarMeet(slot, now) || (state.city[kind] ?? -1) >= slot)
      return { state, ladder: "fame", xp: 0 };
    const paid = withXp(
      { ...state, city: { ...state.city, [kind]: slot } },
      "fame",
      CAR_MEET_XP,
    );
    return { ...paid, ladder: "fame" };
  }
  const seconds = now / 1000;
  const live = [0, CITY_JOIN_GRACE].some(
    (back) => cityEventAt(kind, seconds - back)?.slot === slot,
  );
  if (!live || (state.city[kind] ?? -1) >= slot)
    return { state, ladder: CITY_EVENT_LADDER[kind], xp: 0 };
  const ladder = CITY_EVENT_LADDER[kind];
  const paid = withXp(
    { ...state, city: { ...state.city, [kind]: slot } },
    ladder,
    CITY_EVENT_XP[kind],
  );
  return { ...paid, ladder };
}

/** The previous forecourt remains valid just long enough for an in-flight check-in. */
function activeCarMeet(slot: number, now: number) {
  return [now, now - CITY_JOIN_GRACE * 1000]
    .map(meetAt)
    .find((meet) => meet.slot === slot);
}

/** Meters past `JOIN_RADIUS` allowed for the walk between the client's check
 * and the server's last accepted position (a chase moves too). */
export const CITY_EVENT_SLACK = 20;

/**
 * Whether a player at `at` (the server's accepted city position, null when it
 * has none) is close enough to claim the occurrence: within the join radius
 * plus slack of where that event is now or was at any point in the join grace.
 */
export function cityEventReachable(
  kind: CityEventKind,
  slot: number,
  now: number,
  at: readonly [number, number] | null,
): boolean {
  if (!at) return false;
  // sample the whole grace window (every 5 s), since a chase moves
  for (let back = 0; back <= CITY_JOIN_GRACE; back += 5) {
    const event = cityEventAt(kind, now / 1000 - back);
    if (
      event?.slot === slot &&
      Math.hypot(at[0] - event.where[0], at[1] - event.where[1]) <=
        JOIN_RADIUS + CITY_EVENT_SLACK
    )
      return true;
  }
  return false;
}

/** Require the account's saved car and a server-observed on-foot city pose. */
export function parkedCarMeetReachable(
  slot: number,
  now: number,
  pose: { x: number; z: number; action: string } | null,
  car: ParkedCar | null,
): boolean {
  const meet = activeCarMeet(slot, now);
  return (
    !!meet &&
    !!pose &&
    canAttendMeet(meet, car, [pose.x, pose.z], isOffFootAction(pose.action))
  );
}

/**
 * Being at a club on one of its nights pays Fame XP once per night, whenever
 * in the night the player first checks in. The claim is the night's end on
 * the server's clock, so a replay, or a lower time, pays nothing. Rooms 18+
 * pay nothing. Walk-in venues require the server-derived venue to match
 * (`visitVerified`). shortcut: for non-walk-in clubs the server only knows
 * the room the client names, not which room socket the player holds; the
 * claim limit is one per night.
 */
export function applyEventNight(
  state: ProgressState,
  room: RoomId,
  now: number,
): { state: ProgressState; ladder: Ladder; xp: number } {
  let next = state;
  let xp = 0;
  if (mayEnter(room, false)) {
    // a night that ended a moment ago still counts (see CITY_JOIN_GRACE)
    const ends = new Map<ClubNight["id"], number>();
    for (const at of [now - CITY_JOIN_GRACE * 1000, now])
      for (const night of schedule(at))
        if (night.on && night.clubs.includes(room))
          ends.set(night.id, at + night.leftMs);
    for (const [id, end] of ends) {
      if ((next.events[id] ?? 0) >= end) continue;
      const paid = withXp(
        { ...next, events: { ...next.events, [id]: end } },
        "fame",
        EVENT_NIGHT_XP,
      );
      next = paid.state;
      xp += paid.xp;
    }
  }
  return { state: next, ladder: "fame", xp };
}

/**
 * A finished shift pays its configured ladder XP (full for the day's
 * first FULL_PAY_SHIFTS, half after) under the daily cap, and counts toward
 * rank. A result no station can produce is refused (null). A shift arriving
 * within SHIFT_GAP_MS of the last paid one pays nothing and changes nothing.
 * shortcut: `right` is the client's word (a script can claim a clean shift),
 * so the gap and the daily cap are the only brakes; the real fix is the
 * server replaying the tickets.
 */
export function applyShift(
  state: ProgressState,
  job: Job,
  result: ShiftResult,
  now: number,
): { state: ProgressState; ladder: Ladder; xp: number } | null {
  const day = Math.max(dayOf(now), state.day);
  const settled = settleShift(state.shifts, job, result, day);
  if (settled.shifts === state.shifts) return null;
  const ladder = GAME_LADDERS[job];
  if (now - state.shiftAt < SHIFT_GAP_MS) return { state, ladder, xp: 0 };
  const paid = payCapped(
    { ...state, shifts: settled.shifts, shiftAt: now },
    ladder,
    settled.xp,
    now,
  );
  return { ...paid, ladder };
}

/**
 * A committed shift settlement receipt row from `progress_shift_receipts`. A
 * retried request with the same `settlementId` is answered from this receipt
 * instead of paying twice.
 */
export type ShiftReceipt = {
  userId: string;
  settlementId: string;
  job: Job;
  right: number;
  tips: number;
  ladder: Ladder;
  xpAwarded: number;
  createdAt: number;
};

/** Parses a `progress_shift_receipts` D1 row, or null when missing or damaged. */
export function parseShiftReceiptRow(row: unknown): ShiftReceipt | null {
  if (typeof row !== "object" || row === null) return null;
  const f = new Map<string, unknown>(Object.entries(row));
  const userId = f.get("user_id");
  const settlementId = f.get("settlement_id");
  const job = f.get("job");
  const right = f.get("right_count");
  const tips = f.get("tips");
  const ladder = f.get("ladder");
  const xpAwarded = f.get("xp_awarded");
  const createdAt = f.get("created_at");
  if (
    typeof userId !== "string" ||
    userId === "" ||
    !isShiftSettlementId(settlementId) ||
    !isJob(job) ||
    !isValidShiftResult(right, tips) ||
    !wholeNumber(xpAwarded) ||
    !wholeNumber(createdAt)
  )
    return null;
  const expectedLadder = GAME_LADDERS[job];
  if (ladder !== expectedLadder) return null;
  return {
    userId,
    settlementId,
    job,
    right: Number(right),
    tips: Number(tips),
    ladder: expectedLadder,
    xpAwarded,
    createdAt,
  };
}

/** Whether a retried shift payload matches its committed receipt. */
export function matchesShiftReceipt(
  receipt: ShiftReceipt,
  job: Job,
  result: ShiftResult,
): boolean {
  return (
    receipt.job === job &&
    receipt.right === result.right &&
    receipt.tips === result.tips
  );
}

/**
 * Lifting an item from a counter that sells it pays Street XP once per item
 * per account, under the daily cap; the claim is kept even when the cap eats
 * the XP. A pair no shop could produce is refused (null). shortcut: the
 * server can't see the stealth game or what the account owns, so a script
 * can claim any liftable item once; the claim limit, the cap and the
 * progress rate limit are the only brakes.
 */
export function applyLift(
  state: ProgressState,
  item: string,
  store: string,
  now: number,
): { state: ProgressState; ladder: Ladder; xp: number } | null {
  if (!liftable(store, item)) return null;
  if (state.lifted.includes(item)) return { state, ladder: "street", xp: 0 };
  const paid = payCapped(
    { ...state, lifted: [...state.lifted, item] },
    "street",
    LIFT_XP,
    now,
  );
  return { ...paid, ladder: "street" };
}

/**
 * A server-issued courier contract row from `courier_contracts`. `pickup` is
 * null only for contracts created before migration 0012; the observed times
 * are server clock (ms) when the accepted position first reached each zone.
 */
export type CourierContract = {
  id: string;
  userId: string;
  pickup: number | null;
  drop: number;
  endsAt: number;
  status: "active" | CourierResult;
  health: number | null;
  xpAwarded: number | null;
  pickupObservedAt: number | null;
  dropObservedAt: number | null;
};

/** Server-observed timestamps for a courier route's pickup and drop zones. */
export type ObservedCourierMilestones = {
  pickupObservedAt: number | null;
  dropObservedAt: number | null;
};

/** An active courier contract watched by a city RoomInstance. */
export type ActiveCourierWatch = {
  id: string;
  userId: string;
  pickup: number;
  drop: number;
  endsAt: number;
  pickupObservedAt: number | null;
  dropObservedAt: number | null;
};

/** A positive safe integer (a valid millisecond timestamp). */
function positiveWhole(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) > 0;
}

/** Whether a server-accepted city position is close enough to accept a pickup. */
export function courierPickupReachable(
  pickup: number,
  at: readonly [number, number] | null,
): boolean {
  if (
    !at ||
    !Number.isInteger(pickup) ||
    pickup < 0 ||
    pickup >= COURIER_PICKUPS.length
  )
    return false;
  const from = COURIER_PICKUPS[pickup].at;
  return (
    Math.hypot(at[0] - from[0], at[1] - from[1]) <=
    PICKUP_REACH + COURIER_OBSERVE_SLACK
  );
}

/** Whether a server-accepted city position is close enough to complete a drop. */
export function courierDropReachable(
  drop: number,
  at: readonly [number, number] | null,
): boolean {
  if (
    !at ||
    !Number.isInteger(drop) ||
    drop < 0 ||
    drop >= COURIER_DROPS.length
  )
    return false;
  const to = COURIER_DROPS[drop].at;
  return (
    Math.hypot(at[0] - to[0], at[1] - to[1]) <=
    DROP_REACH + COURIER_OBSERVE_SLACK
  );
}

/**
 * Advances a watched courier contract when a player's server-accepted city
 * position enters the next unvisited milestone zone inside the contract window.
 * Drop proximity is ignored until pickup has been observed, and existing
 * timestamps are never overwritten.
 */
export function observeCourierPosition(
  contract: ActiveCourierWatch,
  x: number,
  z: number,
  now: number,
): {
  contract: ActiveCourierWatch;
  milestone: "pickup" | "drop";
  observedAt: number;
} | null {
  // Past the contract window (plus grace) nothing more is observed.
  if (!positiveWhole(now) || now > contract.endsAt + COURIER_SETTLE_GRACE_MS)
    return null;
  if (contract.pickupObservedAt === null) {
    if (!courierPickupReachable(contract.pickup, [x, z])) return null;
    return {
      contract: { ...contract, pickupObservedAt: now },
      milestone: "pickup",
      observedAt: now,
    };
  }
  if (
    contract.dropObservedAt === null &&
    now >= contract.pickupObservedAt &&
    courierDropReachable(contract.drop, [x, z])
  ) {
    return {
      contract: { ...contract, dropObservedAt: now },
      milestone: "drop",
      observedAt: now,
    };
  }
  return null;
}

/**
 * Folds pending in-memory milestone timestamps from RoomInstance into a DB
 * contract without overwriting persisted values or accepting out-of-order /
 * late pending observations.
 */
export function mergeCourierMilestones(
  contract: CourierContract,
  observed?: Partial<ObservedCourierMilestones>,
): CourierContract {
  if (contract.status !== "active" || !observed) return contract;
  // Pending times must fall inside the window and keep pickup-before-drop order.
  const maxAt = contract.endsAt + COURIER_SETTLE_GRACE_MS;
  const pickupObservedAt =
    contract.pickupObservedAt ??
    (positiveWhole(observed.pickupObservedAt) &&
    observed.pickupObservedAt <= maxAt
      ? observed.pickupObservedAt
      : null);
  const dropObservedAt =
    contract.dropObservedAt ??
    (pickupObservedAt !== null &&
    positiveWhole(observed.dropObservedAt) &&
    observed.dropObservedAt >= pickupObservedAt &&
    observed.dropObservedAt <= maxAt
      ? observed.dropObservedAt
      : null);
  if (
    pickupObservedAt === contract.pickupObservedAt &&
    dropObservedAt === contract.dropObservedAt
  )
    return contract;
  return { ...contract, pickupObservedAt, dropObservedAt };
}

/** Parses a `courier_contracts` D1 row, or null when missing or damaged. */
export function parseCourierContractRow(row: unknown): CourierContract | null {
  if (typeof row !== "object" || row === null) return null;
  const f = new Map<string, unknown>(Object.entries(row));
  const id = f.get("id");
  const userId = f.get("user_id");
  const pickupRaw = f.get("pickup_index");
  const drop = f.get("drop_index");
  const endsAt = f.get("ends_at");
  const status = f.get("status");
  const health = f.get("health");
  const xpAwarded = f.get("xp_awarded");
  const pickupObsRaw = f.get("pickup_observed_at");
  const dropObsRaw = f.get("drop_observed_at");
  if (
    !isCourierClaimId(id) ||
    typeof userId !== "string" ||
    userId === "" ||
    !wholeNumber(drop) ||
    drop >= COURIER_DROPS.length ||
    !wholeNumber(endsAt) ||
    endsAt <= 0 ||
    (status !== "active" && !isCourierResult(status))
  )
    return null;
  // Pre-0012 rows have no pickup column value (null) and no observed times.
  const pickup =
    pickupRaw === undefined || pickupRaw === null ? null : pickupRaw;
  if (
    pickup !== null &&
    (!wholeNumber(pickup) || !validCourierRoute(pickup, drop))
  )
    return null;
  if (health !== null && (!wholeNumber(health) || health > 100)) return null;
  if (xpAwarded !== null && !wholeNumber(xpAwarded)) return null;
  const pickupObservedAt =
    pickupObsRaw === undefined || pickupObsRaw === null ? null : pickupObsRaw;
  const dropObservedAt =
    dropObsRaw === undefined || dropObsRaw === null ? null : dropObsRaw;
  if (pickupObservedAt !== null && !positiveWhole(pickupObservedAt))
    return null;
  if (dropObservedAt !== null && !positiveWhole(dropObservedAt)) return null;
  if (
    pickupObservedAt !== null &&
    dropObservedAt !== null &&
    dropObservedAt < pickupObservedAt
  )
    return null;
  return {
    id,
    userId,
    pickup,
    drop,
    endsAt,
    status,
    health,
    xpAwarded,
    pickupObservedAt,
    dropObservedAt,
  };
}

/**
 * Settles a server-issued courier contract once. Replays and already-settled
 * contracts are idempotent no-ops returning `xp: 0`. Deliveries require both
 * server-observed pickup and drop milestones and evaluate the deadline against
 * `dropObservedAt` so delayed retries do not expire on-time completions.
 */
export function applyCourierSettle(
  state: ProgressState,
  contract: CourierContract,
  outcome: CourierResult,
  health: number,
  now: number,
):
  | {
      state: ProgressState;
      status: CourierResult;
      ladder: "street";
      xp: number;
      alreadySettled: boolean;
    }
  | { incomplete: true }
  | null {
  if (
    !isCourierResult(outcome) ||
    !Number.isInteger(health) ||
    health < 0 ||
    health > 100
  )
    return null;
  if (contract.status !== "active")
    return {
      state,
      status: contract.status,
      ladder: "street",
      xp: 0,
      alreadySettled: true,
    };
  // Only a delivery pays; failures just close the contract with that status.
  if (outcome !== "delivered")
    return {
      state,
      status: outcome,
      ladder: "street",
      xp: 0,
      alreadySettled: false,
    };
  // Contracts created before migration 0012 have pickup === null (no tracked
  // route columns); settle them under the legacy deadline rule so deploy never
  // strands an in-flight run, while all post-0012 contracts require milestones.
  if (contract.pickup === null) {
    if (now > contract.endsAt + COURIER_SETTLE_GRACE_MS)
      return {
        state,
        status: "expired",
        ladder: "street",
        xp: 0,
        alreadySettled: false,
      };
  } else if (
    // Tracked route: both zones must have been seen by the server. Until then
    // the claim is incomplete (retry), unless the window has closed.
    contract.pickupObservedAt === null ||
    contract.dropObservedAt === null
  ) {
    if (now > contract.endsAt + COURIER_SETTLE_GRACE_MS)
      return {
        state,
        status: "expired",
        ladder: "street",
        xp: 0,
        alreadySettled: false,
      };
    return { incomplete: true };
  } else if (contract.dropObservedAt < contract.pickupObservedAt) {
    // Impossible order: a damaged row, so refuse rather than guess.
    return null;
  } else if (
    contract.dropObservedAt >
    contract.endsAt + COURIER_SETTLE_GRACE_MS
  ) {
    return {
      state,
      status: "expired",
      ladder: "street",
      xp: 0,
      alreadySettled: false,
    };
  }
  // Cargo health scales the pay; a wrecked delivery owes nothing but is still
  // recorded as delivered.
  const owed = courierXpForHealth(health);
  if (owed === 0)
    return {
      state,
      status: "delivered",
      ladder: "street",
      xp: 0,
      alreadySettled: false,
    };
  const paid = payCapped(state, "street", owed, now);
  return {
    state: paid.state,
    status: "delivered",
    ladder: "street",
    xp: paid.xp,
    alreadySettled: false,
  };
}

/** The state with a new title, or null when that title isn't earned. */
export function applyTitle(
  state: ProgressState,
  title: string | null,
): ProgressState | null {
  const before: Progression = {
    ...cleanProgression(null),
    xp: state.xp,
    title: state.title,
  };
  const after = selectTitle(before, title);
  // selectTitle hands back its input when the title isn't earned.
  return after === before ? null : { ...state, title: after.title };
}

/**
 * The client-facing Progression: the server's XP, title and claims (copies, so
 * callers cannot mutate the stored state).
 */
export function progressionOf(state: ProgressState): Progression {
  return {
    version: 1,
    xp: { ...state.xp },
    title: state.title,
    events: { ...state.events },
    city: { ...state.city },
    hobbies: [...state.hobbies],
  };
}

/**
 * An account's first state: what its cloud save already says (earned before
 * the server kept progress), or nothing. Weekly boards ignore this import,
 * since they count only activity the server saw.
 */
export function seedState(save: SaveV1 | null): ProgressState {
  if (!save) return freshState();
  return {
    ...freshState(),
    xp: { ...save.progression.xp },
    title: save.progression.title,
    visited: [...save.visited],
    city: { ...save.progression.city },
    events: { ...save.progression.events },
    challenges: { ...save.challenges, done: [...save.challenges.done] },
    shifts: { ...save.shifts, worked: { ...save.shifts.worked } },
    lifted: cleanLifted(Object.keys(save.crime.stolen)),
    hobbies: earnedGuestHobbies(save),
    bests: { ...save.bests },
    ...(save.achievements?.claimed.length
      ? { achievementClaims: verifiedGuestAchievementClaims(save) }
      : {}),
  };
}

/**
 * Most XP one ladder takes from a guest's save at signup. A guest's XP is the
 * client's own word, so this bounds what a forged save can start an account
 * with; real guest play rarely gets near it.
 */
export const IMPORT_XP_CAP = 10_000;

/**
 * The account's state with a guest's local progress folded in, at signup:
 * the larger of each ladder's XP (capped, never summed, so a place already
 * paid for isn't paid twice and a newer server total is never lowered), the
 * union of visited places, the later city-event claim per kind, the better of
 * each best, the union of stolen items (already paid), and the guest's title
 * if the account has none and the merged XP earns it. Days and the daily cap are
 * untouched, and the weekly boards never see an import. Returns `state`
 * itself when nothing changes.
 */
export function importGuestProgress(
  state: ProgressState,
  save: SaveV1,
): ProgressState {
  const xp = { ...state.xp };
  for (const ladder of LADDERS)
    xp[ladder] = Math.max(
      xp[ladder],
      Math.min(IMPORT_XP_CAP, save.progression.xp[ladder]),
    );
  const visited = [...state.visited];
  for (const room of save.visited)
    if (mayEnter(room, false) && !visited.includes(room)) visited.push(room);
  const bests: Bests = { ...state.bests };
  for (const [game, score] of Object.entries(cleanBests(save.bests)))
    if (
      isPrizeGame(game) &&
      isPlausibleScore(game, score) &&
      beats(game, score, bests[game])
    )
      bests[game] = score;
  // keep the later claim per kind, so a live event joined as a guest isn't
  // paid again once the account is signed in
  const city = { ...state.city };
  for (const kind of CITY_ATTENDANCE_KINDS) {
    const claimed = save.progression.city[kind];
    if (claimed !== undefined && claimed > (city[kind] ?? -1))
      city[kind] = claimed;
  }
  // Early guest builds recorded attendance directly in the car meet journal.
  const legacySlot = save.carMeets?.slot;
  if (legacySlot !== undefined && legacySlot > (city["car-meet"] ?? -1))
    city["car-meet"] = legacySlot;
  // items the guest already stole were paid in their XP; claim them so the
  // account can't be paid for them again
  const lifted = cleanLifted([
    ...state.lifted,
    ...Object.keys(save.crime.stolen),
  ]);
  const hobbies = cleanHobbyClaims([
    ...state.hobbies,
    ...earnedGuestHobbies(save),
  ]);
  const achievementClaims = [
    ...new Set([
      ...(state.achievementClaims ?? []),
      ...verifiedGuestAchievementClaims(save),
    ]),
  ];
  const merged: ProgressState = {
    ...state,
    xp,
    visited,
    bests,
    city,
    lifted,
    hobbies,
    ...(achievementClaims.length ? { achievementClaims } : {}),
  };
  const titled =
    merged.title === null ? applyTitle(merged, save.progression.title) : null;
  const next = titled ?? merged;
  // Cheap structural comparison so an import that changed nothing returns the
  // same object and the caller skips a D1 write.
  const same =
    next.title === state.title &&
    next.visited.length === state.visited.length &&
    next.lifted.length === state.lifted.length &&
    next.hobbies.length === state.hobbies.length &&
    achievementClaims.length === (state.achievementClaims?.length ?? 0) &&
    JSON.stringify(next.city) === JSON.stringify(state.city) &&
    JSON.stringify(next.xp) === JSON.stringify(state.xp) &&
    JSON.stringify(next.bests) === JSON.stringify(state.bests);
  return same ? state : next;
}

/** A stored list of lifted item ids: known catalog items, unique, capped. */
function cleanLifted(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  for (const id of value)
    if (typeof id === "string" && shopItem(id)) ids.add(id);
  return [...ids].slice(0, MAX_LIFTED);
}

/** A non-negative safe integer: what every numeric D1 column must hold. */
function wholeNumber(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

/** Parses a JSON text column; anything else or damaged text reads as null. */
function parseJson(value: unknown): unknown {
  try {
    return typeof value === "string" ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

/**
 * A `progress` row from D1 as a state plus its revision (for optimistic
 * writes), or null if a number column is damaged. Damaged JSON columns fall
 * back to empty.
 */
export function parseProgressRow(
  row: unknown,
): { state: ProgressState; rev: number } | null {
  if (typeof row !== "object" || row === null) return null;
  const f = new Map<string, unknown>(Object.entries(row));
  const street = f.get("street_xp");
  const fame = f.get("fame_xp");
  const hustle = f.get("hustle_xp");
  const day = f.get("day");
  const dayXp = f.get("day_xp");
  const rev = f.get("rev");
  const shiftAt = f.get("shift_at");
  const title = f.get("title");
  if (
    !wholeNumber(street) ||
    !wholeNumber(fame) ||
    !wholeNumber(hustle) ||
    !wholeNumber(day) ||
    !wholeNumber(dayXp) ||
    !wholeNumber(shiftAt) ||
    !wholeNumber(rev)
  )
    return null;
  const visited = parseJson(f.get("visited"));
  const achievementClaims = cleanAchievementIds(
    parseJson(f.get("achievement_claims")),
  );
  const state: ProgressState = {
    ...freshState(),
    xp: { street, fame, hustle },
    visited: Array.isArray(visited) ? visited.filter(isRoomId) : [],
    city: cleanCityClaims(parseJson(f.get("city"))),
    events: cleanEventClaims(parseJson(f.get("events"))),
    challenges: cleanChallenges(parseJson(f.get("challenges"))),
    shifts: cleanShifts(parseJson(f.get("shifts"))),
    shiftAt,
    lifted: cleanLifted(parseJson(f.get("lifted"))),
    hobbies: cleanHobbyClaims(parseJson(f.get("hobbies"))),
    ...(achievementClaims.length ? { achievementClaims } : {}),
    bests: cleanBests(parseJson(f.get("bests"))),
    day,
    dayXp,
  };
  // keep a stored title only while it is still valid for these XP totals
  const kept = typeof title === "string" ? applyTitle(state, title) : null;
  return { state: kept ?? state, rev };
}

/** Only claims backed by the guest journal are imported, never unknown ids. */
function earnedGuestHobbies(save: SaveV1): string[] {
  const earned = new Set(
    earnedHobbyMilestones(save).map((milestone) => milestone.id),
  );
  return cleanHobbyClaims(save.progression.hobbies).filter((id) =>
    earned.has(id),
  );
}

/** Reconcile a validated uploaded hobby journal against the server's paid
 * claims. The record and XP are committed with the same progress revision. */
export function applyHobbyMilestones(
  state: ProgressState,
  save: SaveV1,
): { state: ProgressState; xp: Partial<Record<Ladder, number>> } {
  const earned = earnedHobbyMilestones(save).filter(
    (milestone) => !state.hobbies.includes(milestone.id),
  );
  if (!earned.length) return { state, xp: {} };
  let next = {
    ...state,
    hobbies: [...state.hobbies, ...earned.map((milestone) => milestone.id)],
  };
  const xp: Partial<Record<Ladder, number>> = {};
  for (const milestone of earned) {
    const paid = withXp(next, milestone.ladder, milestone.xp);
    next = paid.state;
    xp[milestone.ladder] = (xp[milestone.ladder] ?? 0) + paid.xp;
  }
  return { state: next, xp };
}

/** Guest signup already imports XP, so retain evidenced bonus claims as receipts. */
function verifiedGuestAchievementClaims(save: SaveV1): string[] {
  const stats = verifiedAchievementStats(save.bests, save.visited);
  return (save.achievements?.claimed ?? []).filter(
    (id) => verifiedAchievementReward(stats, id) !== null,
  );
}
