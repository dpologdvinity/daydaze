// The database side of server-owned progress: loading and seeding an account's
// row, writing a graded score or visit together with its weekly-board rows, and
// reading the boards. The rules live in ./progressCore.ts; this only moves them
// to and from D1 (anything shaped like `Db`, so Node tests run it on SQLite).
// Guests have no row (their progress is local). Tables: progress,
// weekly_scores, weekly_xp, courier_contracts, progress_shift_receipts and
// saves (see server/migrations/). Every write is optimistic: it succeeds only
// if the row is still at the revision (`rev`) it was read at.

import {
  mergeAchievementProgress,
  withAccountAchievementClaims,
} from "../../src/game/economy/achievementProgress.ts";
import {
  COURIER_DURATION,
  validCourierRoute,
  type CourierResult,
} from "../../src/game/city/events/courier.ts";
import { dayOf } from "../../src/game/economy/challenges.ts";
import {
  isShiftSettlementId,
  settleShift,
  type Job,
  type ShiftResult,
} from "../../src/game/economy/shifts.ts";
import { mergePhotoAssignments } from "../../src/game/photo/photoAssignments.ts";
import { mergeCarMeetJournal } from "../../src/game/city/traffic/carMeets.ts";
import type { PrizeGame } from "../../src/game/economy/prizes.ts";
import { scorePrize } from "../../src/game/progression/prizeRewards.ts";
import { adoptHobbyPrizeState } from "../../src/game/progression/hobbyRewards.ts";
import { earn } from "../../src/game/economy/wallet.ts";
import { addXp, LADDERS } from "../../src/game/progression/progression.ts";
import { PRIZE_TABLES } from "../../src/game/economy/prizes.ts";
import { type Ladder } from "../../src/game/progression/progression.ts";
import type { Board, CourierClaim } from "../../src/net/progress.ts";
import {
  earnedHobbyScores,
  freeHobbyPractices,
  confirmHobbyScores,
  mergeHobbyUpload,
  mergeHobbyRecords,
} from "../../src/game/progression/hobbyMilestones.ts";
import { loadSave, serializeSave, type SaveV1 } from "../../src/game/save.ts";
import {
  applyCourierSettle,
  applyHobbyMilestones,
  applyScore,
  applyShift,
  COURIER_SETTLE_GRACE_MS,
  importGuestProgress,
  matchesShiftReceipt,
  mergeCourierMilestones,
  progressionOf,
  parseCourierContractRow,
  parseProgressRow,
  parseShiftReceiptRow,
  seedState,
  SHIFT_GAP_MS,
  weekOf,
  weekStartMs,
  type ActiveCourierWatch,
  type ObservedCourierMilestones,
  type ProgressState,
} from "./progressCore.ts";
import { newCourierClaimId } from "./sessions.ts";

/** One prepared D1 statement; `env.DB.prepare(...)` fits, and so does a test shim. */
export type Statement = {
  bind(...values: unknown[]): Statement;
  first(): Promise<Record<string, unknown> | null>;
  all(): Promise<{ results: Record<string, unknown>[] }>;
  run(): Promise<unknown>;
};
/** The slice of D1 this module uses; Node tests satisfy it with SQLite. */
export type Db = {
  prepare(sql: string): Statement;
  batch(
    statements: Statement[],
  ): Promise<
    { meta: { changes: number }; results: Record<string, unknown>[] }[]
  >;
};

/** Weeks of board history kept; older rows are deleted on each write. */
const KEEP_WEEKS = 8;
/** Rows a board returns. */
const BOARD_SIZE = 20;
/** Times a write that lost a race to another request re-reads and retries. */
const MAX_ATTEMPTS = 3;

/** A progress row and the revision it was read at. */
export type Loaded = { state: ProgressState; rev: number };

/** Reads and validates the account's progress row; null if absent or damaged. */
async function read(db: Db, userId: string): Promise<Loaded | null> {
  const row = await db
    .prepare("SELECT * FROM progress WHERE user_id = ?")
    .bind(userId)
    .first();
  return parseProgressRow(row);
}

/**
 * The account's progress, created on first contact from its stored cloud
 * save (what it earned before the server kept progress). Call before
 * replacing the save, so an upload can't choose its own starting point.
 */
export async function loadProgress(
  db: Db,
  userId: string,
  name: string,
): Promise<Loaded> {
  const existing = await read(db, userId);
  if (existing) return existing;
  const stored = await db
    .prepare("SELECT data FROM saves WHERE user_id = ?")
    .bind(userId)
    .first();
  const seed = seedState(
    typeof stored?.data === "string" ? loadSave(stored.data, name) : null,
  );
  await db
    .prepare(
      `INSERT OR IGNORE INTO progress
       (user_id, street_xp, fame_xp, hustle_xp, title, visited, bests,
        city, events, challenges, shifts, shift_at, lifted, hobbies, achievement_claims, day, day_xp,
        rev, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?)`,
    )
    .bind(
      userId,
      seed.xp.street,
      seed.xp.fame,
      seed.xp.hustle,
      seed.title,
      JSON.stringify(seed.visited),
      JSON.stringify(seed.bests),
      JSON.stringify(seed.city),
      JSON.stringify(seed.events),
      JSON.stringify(seed.challenges),
      JSON.stringify(seed.shifts),
      seed.shiftAt,
      JSON.stringify(seed.lifted),
      JSON.stringify(seed.hobbies),
      JSON.stringify(seed.achievementClaims ?? []),
      Date.now(),
    )
    .run();
  // another request may have inserted first; read what is really there
  const loaded = await read(db, userId);
  if (!loaded) throw new Error("progress row missing after insert");
  return loaded;
}

/** What a write tells the client beyond the new totals (grade, XP gained). */
export type Outcome = Record<string, string | number | boolean>;

/** What a write adds to the weekly boards. */
export type WeeklyEffects = {
  /** The score to offer the game's board (its best this week wins). */
  score?: { game: PrizeGame; value: number };
  /** Several scores at once (e.g. hobby scores confirmed by one upload). */
  scores?: { game: PrizeGame; value: number }[];
  /** Hobby receipt ids being committed with this write (see hobbyMilestones). */
  receipts?: string[];
  /** XP from newly paid hobby milestones, added to the weekly XP board. */
  hobbyXp?: Partial<Record<Ladder, number>>;
  /** XP to add to the weekly board for one ladder. */
  xp?: { ladder: Ladder; amount: number };
  /** Save accompanying a newly paid hobby claim, guarded by the same revision. */
  save?: SaveV1;
};

/**
 * Writes the next state if the row is still at `rev` and, in the same batch
 * and only then, the weekly rows. Returns false when another request got in
 * first, having changed nothing; the caller re-reads and decides again.
 *
 * Batches run in one transaction, so the weekly rows come first, each guarded
 * by "the row is still at the revision we read", and the UPDATE that bumps
 * the revision comes last. Checking for the bumped revision afterwards would
 * wrongly pass when the other request's write happened to land on it.
 */
async function write(
  db: Db,
  userId: string,
  from: Loaded,
  next: ProgressState,
  effects: WeeklyEffects,
  now: number,
): Promise<boolean> {
  const week = weekOf(now);
  const applied =
    "EXISTS (SELECT 1 FROM progress WHERE user_id = ? AND rev = ?)";
  const statements: Statement[] = [];
  const { score, xp, scores, receipts, hobbyXp, save } = effects;
  for (const entry of [...(score ? [score] : []), ...(scores ?? [])]) {
    // `better` is one of two fixed operators, never request input
    const better = PRIZE_TABLES[entry.game].lower ? "<" : ">";
    const pick = PRIZE_TABLES[entry.game].lower ? "MIN" : "MAX";
    statements.push(
      db
        .prepare(
          `INSERT INTO weekly_scores (week, game, user_id, score, at)
         SELECT ?, ?, ?, ?, ? WHERE ${applied}
         ON CONFLICT (week, game, user_id) DO UPDATE SET
           at = CASE WHEN excluded.score ${better} score THEN excluded.at ELSE at END,
           score = ${pick}(score, excluded.score)`,
        )
        .bind(week, entry.game, userId, entry.value, now, userId, from.rev),
    );
  }
  for (const entry of [
    ...(xp ? [xp] : []),
    ...(["street", "hustle", "fame"] as const).map((ladder) => ({
      ladder,
      amount: hobbyXp?.[ladder] ?? 0,
    })),
  ])
    if (entry.amount > 0)
      statements.push(
        db
          .prepare(
            `INSERT INTO weekly_xp (week, ladder, user_id, xp, at)
         SELECT ?, ?, ?, ?, ? WHERE ${applied}
         ON CONFLICT (week, ladder, user_id) DO UPDATE SET
           xp = xp + excluded.xp, at = excluded.at`,
          )
          .bind(
            week,
            entry.ladder,
            userId,
            entry.amount,
            now,
            userId,
            from.rev,
          ),
      );
  if (save)
    statements.push(
      db
        .prepare(
          `INSERT INTO saves (user_id, data, updated_at)
           SELECT ?, ?, ? WHERE ${applied}
           ON CONFLICT (user_id) DO UPDATE
             SET data = excluded.data, updated_at = excluded.updated_at`,
        )
        .bind(userId, serializeSave(save), now, userId, from.rev),
    );
  if (receipts?.length)
    statements.push(
      db
        .prepare(
          `INSERT INTO progress_score_receipts (user_id, operation_id)
    SELECT ?, value FROM json_each(?) WHERE ${applied}`,
        )
        .bind(userId, JSON.stringify(receipts), userId, from.rev),
    );
  statements.push(
    db
      .prepare(
        `UPDATE progress
          SET street_xp = ?, fame_xp = ?, hustle_xp = ?, title = ?,
              visited = ?, bests = ?, city = ?, events = ?, challenges = ?,
              shifts = ?, shift_at = ?, lifted = ?, hobbies = ?, achievement_claims = ?, day = ?, day_xp = ?,
              rev = rev + 1, updated_at = ?
        WHERE user_id = ? AND rev = ?`,
      )
      .bind(
        next.xp.street,
        next.xp.fame,
        next.xp.hustle,
        next.title,
        JSON.stringify(next.visited),
        JSON.stringify(next.bests),
        JSON.stringify(next.city),
        JSON.stringify(next.events),
        JSON.stringify(next.challenges),
        JSON.stringify(next.shifts),
        next.shiftAt,
        JSON.stringify(next.lifted),
        JSON.stringify(next.hobbies),
        JSON.stringify(next.achievementClaims ?? []),
        next.day,
        next.dayXp,
        now,
        userId,
        from.rev,
      ),
  );
  const updateAt = statements.length - 1;
  const oldest = week - KEEP_WEEKS;
  statements.push(
    db.prepare("DELETE FROM weekly_scores WHERE week < ?").bind(oldest),
    db.prepare("DELETE FROM weekly_xp WHERE week < ?").bind(oldest),
  );
  const results = await db.batch(statements);
  return results[updateAt]?.meta.changes === 1;
}

/**
 * Reads the account's progress, lets `decide` produce the next state and its
 * weekly effects, and writes it; retries when another request wrote first.
 * `decide` returns null to refuse (nothing is written); `null` comes back
 * then, and `"busy"` after repeated lost races.
 */
export async function updateProgress(
  db: Db,
  userId: string,
  name: string,
  now: number,
  decide: (
    state: ProgressState,
  ) => { state: ProgressState; effects: WeeklyEffects; result: Outcome } | null,
): Promise<
  { state: ProgressState; rev: number; result: Outcome } | null | "busy"
> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const from = await loadProgress(db, userId, name);
    const decided = decide(from.state);
    if (!decided) return null;
    // nothing changed (a place already visited): no write, no revision bump
    if (decided.state === from.state)
      return { state: from.state, rev: from.rev, result: decided.result };
    if (await write(db, userId, from, decided.state, decided.effects, now))
      return {
        state: decided.state,
        rev: from.rev + 1,
        result: decided.result,
      };
  }
  return "busy";
}

/**
 * The board's lines and the caller's own row, read in one batch (one
 * transaction), so a write landing in between can't make the caller's rank
 * disagree with the list.
 */
async function readTogether(db: Db, list: Statement, own: Statement) {
  const [lines, mine] = await db.batch([list, own]);
  return {
    results: lines?.results ?? [],
    mine: mine?.results[0] ?? null,
  };
}

/** One board line from a D1 row; a row with unexpected column types is dropped. */
function entryFrom(row: Record<string, unknown>, rank: number) {
  const { name, value } = row;
  return typeof name === "string" && typeof value === "number"
    ? [{ rank, name, value }]
    : [];
}

/** The caller's own rank and value, or null when they have no row this week. */
function rankOf(row: Record<string, unknown> | null) {
  return typeof row?.value === "number" && typeof row.rank === "number"
    ? { rank: row.rank, value: row.value }
    : null;
}

/**
 * This week's best scores in one game, best first. Banned players are left
 * off; the board shows usernames only, never ids.
 */
export async function scoreBoard(
  db: Db,
  game: PrizeGame,
  userId: string,
  now: number,
): Promise<Board> {
  const week = weekOf(now);
  const lower = PRIZE_TABLES[game].lower === true;
  // both operators are fixed strings, never request input
  const order = lower ? "ASC" : "DESC";
  const better = lower ? "<" : ">";
  const list = db
    .prepare(
      `SELECT u.username AS name, w.score AS value
       FROM weekly_scores w JOIN users u ON u.id = w.user_id
      WHERE w.week = ? AND w.game = ?
        AND NOT EXISTS (SELECT 1 FROM bans b WHERE b.player_id = w.user_id)
        AND NOT EXISTS (
          SELECT 1 FROM blocks k
           WHERE (k.blocker_id = ? AND k.blocked_id = w.user_id)
              OR (k.blocker_id = w.user_id AND k.blocked_id = ?)
        )
      ORDER BY w.score ${order}, w.at ASC, w.user_id ASC LIMIT ${BOARD_SIZE}`,
    )
    .bind(week, game, userId, userId);
  // Rank = 1 + the visible rows ahead: better score, then earlier time, then
  // lower id (the same order as the list above), skipping banned and blocked.
  const own = db
    .prepare(
      `SELECT m.score AS value,
            1 + (SELECT COUNT(*) FROM weekly_scores o
                  WHERE o.week = m.week AND o.game = m.game
                    AND NOT EXISTS (SELECT 1 FROM bans b WHERE b.player_id = o.user_id)
                    AND NOT EXISTS (
                      SELECT 1 FROM blocks k
                       WHERE (k.blocker_id = m.user_id AND k.blocked_id = o.user_id)
                          OR (k.blocker_id = o.user_id AND k.blocked_id = m.user_id)
                    )
                    AND (o.score ${better} m.score
                         OR (o.score = m.score AND (o.at < m.at
                              OR (o.at = m.at AND o.user_id < m.user_id))))) AS rank
       FROM weekly_scores m
      WHERE m.week = ? AND m.game = ? AND m.user_id = ?`,
    )
    .bind(week, game, userId);
  const { results, mine } = await readTogether(db, list, own);
  return {
    week,
    startsAt: weekStartMs(week),
    endsAt: weekStartMs(week + 1),
    entries: results.flatMap((row, i) => entryFrom(row, i + 1)),
    you: rankOf(mine),
  };
}

/** This week's XP earned on one ladder, most first. */
export async function ladderBoard(
  db: Db,
  ladder: Ladder,
  userId: string,
  now: number,
): Promise<Board> {
  const week = weekOf(now);
  const list = db
    .prepare(
      `SELECT u.username AS name, w.xp AS value
       FROM weekly_xp w JOIN users u ON u.id = w.user_id
      WHERE w.week = ? AND w.ladder = ?
        AND NOT EXISTS (SELECT 1 FROM bans b WHERE b.player_id = w.user_id)
        AND NOT EXISTS (
          SELECT 1 FROM blocks k
           WHERE (k.blocker_id = ? AND k.blocked_id = w.user_id)
              OR (k.blocker_id = w.user_id AND k.blocked_id = ?)
        )
      ORDER BY w.xp DESC, w.at ASC, w.user_id ASC LIMIT ${BOARD_SIZE}`,
    )
    .bind(week, ladder, userId, userId);
  const own = db
    .prepare(
      `SELECT m.xp AS value,
            1 + (SELECT COUNT(*) FROM weekly_xp o
                  WHERE o.week = m.week AND o.ladder = m.ladder
                    AND NOT EXISTS (SELECT 1 FROM bans b WHERE b.player_id = o.user_id)
                    AND NOT EXISTS (
                      SELECT 1 FROM blocks k
                       WHERE (k.blocker_id = m.user_id AND k.blocked_id = o.user_id)
                          OR (k.blocker_id = o.user_id AND k.blocked_id = m.user_id)
                    )
                    AND (o.xp > m.xp
                         OR (o.xp = m.xp AND (o.at < m.at
                              OR (o.at = m.at AND o.user_id < m.user_id))))) AS rank
       FROM weekly_xp m
      WHERE m.week = ? AND m.ladder = ? AND m.user_id = ?`,
    )
    .bind(week, ladder, userId);
  const { results, mine } = await readTogether(db, list, own);
  return {
    week,
    startsAt: weekStartMs(week),
    endsAt: weekStartMs(week + 1),
    entries: results.flatMap((row, i) => entryFrom(row, i + 1)),
    you: rankOf(mine),
  };
}

/** Which of the hobby score receipt ids this account has already been paid for. */
async function acceptedHobbyReceipts(
  db: Db,
  userId: string,
  ids: string[],
): Promise<Set<unknown>> {
  if (!ids.length) return new Set();
  const rows = await db
    .prepare(
      "SELECT operation_id FROM progress_score_receipts WHERE user_id = ? AND operation_id IN (SELECT value FROM json_each(?))",
    )
    .bind(userId, JSON.stringify(ids))
    .all();
  return new Set(rows.results.map((row) => row.operation_id));
}

/** Score only completions present in the accepted journal, once per account.
 * The game leaderboard and XP are committed with the save and receipt IDs. */
async function settleHobbyScores(
  db: Db,
  userId: string,
  state: ProgressState,
  combined: SaveV1,
  stored: SaveV1 | null,
  now: number,
) {
  const completions = earnedHobbyScores(combined);
  const receiptId = (entry: (typeof completions)[number]) =>
    `${entry.game}:${entry.id}`;
  const ids = completions.map(receiptId);
  const accepted = await acceptedHobbyReceipts(db, userId, ids);
  const receipts: string[] = [];
  const scores = new Map<PrizeGame, number>();
  const xp: Partial<Record<Ladder, number>> = {};
  let next = state;
  const practiced = stored
    ? freeHobbyPractices(stored)
    : freeHobbyPractices(combined, true);
  let coins = 0;
  for (const completion of completions) {
    const id = receiptId(completion);
    // Each completion pays once per account: skip receipts already stored, and
    // record the new ones (even ones that end up paying nothing below).
    if (accepted.has(id)) continue;
    accepted.add(id);
    receipts.push(id);
    // Guest progress was imported before the first account upload.
    if (!stored && (!completion.accountPending || completion.confirmed))
      continue;
    // A practice run pays once per game until the journal says otherwise.
    if (completion.practice) {
      if (practiced.has(completion.game)) continue;
      practiced.add(completion.game);
    }
    const result = applyScore(next, completion.game, completion.score, now);
    if (!result) continue;
    const prize = scorePrize(
      {
        ...combined,
        bests: next.bests,
        challenges: next.challenges,
        progression: progressionOf(next),
      },
      completion.game,
      completion.score,
      now,
    );
    if (prize)
      coins +=
        prize.prize.coins +
        prize.daily +
        addXp(progressionOf(next), result.ladder, result.xp).coins;
    next = result.state;
    xp[result.ladder] = (xp[result.ladder] ?? 0) + result.xp;
    scores.set(
      completion.game,
      Math.max(scores.get(completion.game) ?? 0, completion.score),
    );
  }
  return {
    state: next,
    xp,
    coins,
    receipts,
    scores: [...scores].map(([game, value]) => ({ game, value })),
  };
}

/** Account save upload. New crop records, paid claims and XP share the
 * progress revision, so simultaneous saves keep both permanent discoveries.
 * Ordinary uploads keep their previous last-writer behavior for other fields,
 * but retry if a hobby or progress write changed the revision under them. */
export async function persistAccountSaveWithRev(
  db: Db,
  userId: string,
  name: string,
  save: SaveV1,
  now: number,
  hobbiesOnly = false,
): Promise<{ save: SaveV1; rev: number } | "busy"> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const from = await loadProgress(db, userId, name);
    const row = await db
      .prepare("SELECT data FROM saves WHERE user_id = ?")
      .bind(userId)
      .first();
    const stored =
      typeof row?.data === "string" ? loadSave(row.data, name) : null;
    // A hobbies-only upload needs a stored save to merge into.
    if (hobbiesOnly && !stored) return "busy";
    const known = await acceptedHobbyReceipts(
      db,
      userId,
      earnedHobbyScores(save).map((entry) => `${entry.game}:${entry.id}`),
    );
    const combined = stored
      ? mergeHobbyUpload(stored, save, hobbiesOnly, (game, id) =>
          known.has(`${game}:${id}`),
        )
      : mergeHobbyRecords(save, save);
    // The first upload folds the guest's local progress in; later ones don't.
    const initial = stored ? from.state : importGuestProgress(from.state, save);
    const paid = applyHobbyMilestones(initial, combined);
    const scored = await settleHobbyScores(
      db,
      userId,
      paid.state,
      combined,
      stored,
      now,
    );
    // Hobby coins are server-owned: the upload may not raise them past what was
    // stored; the server adds back what it paid for this upload's rewards.
    const priorCoins = stored?.hobbyCoins ?? 0;
    const included = Math.min(combined.hobbyCoins ?? 0, priorCoins);
    const base = { ...combined, hobbyCoins: included };
    const restored = earn(base.coins, priorCoins - included);
    const milestoneCoins = LADDERS.reduce(
      (coins, ladder) =>
        coins +
        addXp(progressionOf(initial), ladder, paid.xp[ladder] ?? 0).coins,
      0,
    );
    const rewardCoins =
      earn(restored, scored.coins + milestoneCoins) - restored;
    const carMeets = mergeCarMeetJournal(stored?.carMeets, save.carMeets);
    const photoAssignments = mergePhotoAssignments(
      stored?.photoAssignments ?? [],
      save.photoAssignments ?? [],
    );
    // Client-created photo journals are collectibles, not authoritative XP events.
    const owned = withAccountAchievementClaims(
      mergeAchievementProgress(
        {
          ...confirmHobbyScores(
            adoptHobbyPrizeState(
              base,
              {
                ...scored.state,
                hobbyCoins: priorCoins + rewardCoins,
              },
              true,
            ),
          ),
          ...(carMeets ? { carMeets } : {}),
          ...(photoAssignments.length ? { photoAssignments } : {}),
          progression: progressionOf(scored.state),
        },
        stored ?? base,
        false,
      ),
      scored.state.achievementClaims ?? [],
    );
    const hobbyXp = {
      street: (paid.xp.street ?? 0) + (scored.xp.street ?? 0),
      fame: (paid.xp.fame ?? 0) + (scored.xp.fame ?? 0),
      hustle: (paid.xp.hustle ?? 0) + (scored.xp.hustle ?? 0),
    };
    if (
      await write(
        db,
        userId,
        from,
        scored.state,
        {
          scores: scored.scores,
          receipts: scored.receipts,
          hobbyXp,
          save: owned,
        },
        now,
      )
    )
      return { save: owned, rev: from.rev + 1 };
  }
  return "busy";
}

/** Preserve permanent collectibles while a second device uploads a different save.
 * Compare the previously read JSON in the upsert and retry a lost race. */
export async function persistAccountSave(
  db: Db,
  userId: string,
  name: string,
  save: SaveV1,
  now: number,
  hobbiesOnly = false,
): Promise<SaveV1 | "busy"> {
  const result = await persistAccountSaveWithRev(
    db,
    userId,
    name,
    save,
    now,
    hobbiesOnly,
  );
  return result === "busy" ? "busy" : result.save;
}

/** Issues a unique server-owned contract id for a valid courier route. A player
 * has one run at a time, so every active contract without a recorded drop is
 * marked abandoned (otherwise one drive would advance, and pay, all of them);
 * contracts whose drop was seen stay so delayed settlements can still pay. */
export async function issueCourierContract(
  db: Db,
  userId: string,
  pickup: number,
  drop: number,
  now: number,
  pickupObservedAt: number | null = null,
): Promise<CourierClaim | null> {
  if (!validCourierRoute(pickup, drop)) return null;
  if (
    pickupObservedAt !== null &&
    (!Number.isSafeInteger(pickupObservedAt) || pickupObservedAt <= 0)
  )
    return null;
  const id = newCourierClaimId();
  const endsAt = now + COURIER_DURATION;
  await db.batch([
    db
      .prepare(
        `UPDATE courier_contracts
            SET status = 'abandoned', settled_at = ?
          WHERE user_id = ? AND status = 'active'
            AND drop_observed_at IS NULL`,
      )
      .bind(now, userId),
    db
      .prepare(
        `INSERT INTO courier_contracts
           (id, user_id, pickup_index, drop_index, ends_at, status, pickup_observed_at, created_at)
         VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
      )
      .bind(id, userId, pickup, drop, endsAt, pickupObservedAt, now),
  ]);
  return { id, drop, endsAt };
}

/** Loads unexpired active courier contracts needing route observation in a city room. */
export async function loadActiveCourierContracts(
  db: Db,
  userIds: readonly string[],
  now: number,
): Promise<ActiveCourierWatch[]> {
  if (userIds.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT * FROM courier_contracts
        WHERE status = 'active'
          AND pickup_index IS NOT NULL
          AND drop_observed_at IS NULL
          AND ends_at + ? >= ?
          AND user_id IN (SELECT value FROM json_each(?))`,
    )
    .bind(COURIER_SETTLE_GRACE_MS, now, JSON.stringify(userIds))
    .all();
  const watches: ActiveCourierWatch[] = [];
  for (const row of results) {
    const parsed = parseCourierContractRow(row);
    if (parsed && parsed.pickup !== null && parsed.status === "active")
      watches.push({
        id: parsed.id,
        userId: parsed.userId,
        pickup: parsed.pickup,
        drop: parsed.drop,
        endsAt: parsed.endsAt,
        pickupObservedAt: parsed.pickupObservedAt,
        dropObservedAt: parsed.dropObservedAt,
      });
  }
  return watches;
}

/** Records a server-observed pickup or drop milestone once, enforcing route
 * order (`pickup` before `drop`) and the contract's expiry + grace window. */
export async function recordCourierMilestone(
  db: Db,
  userId: string,
  claimId: string,
  milestone: "pickup" | "drop",
  observedAt: number,
): Promise<boolean> {
  if (!Number.isSafeInteger(observedAt) || observedAt <= 0) return false;
  const statement =
    milestone === "pickup"
      ? db
          .prepare(
            `UPDATE courier_contracts
                SET pickup_observed_at = ?
              WHERE id = ? AND user_id = ? AND status = 'active'
                AND pickup_observed_at IS NULL
                AND ends_at + ? >= ?`,
          )
          .bind(
            observedAt,
            claimId,
            userId,
            COURIER_SETTLE_GRACE_MS,
            observedAt,
          )
      : db
          .prepare(
            `UPDATE courier_contracts
                SET drop_observed_at = ?
              WHERE id = ? AND user_id = ? AND status = 'active'
                AND pickup_observed_at IS NOT NULL
                AND pickup_observed_at <= ?
                AND drop_observed_at IS NULL
                AND ends_at + ? >= ?`,
          )
          .bind(
            observedAt,
            claimId,
            userId,
            observedAt,
            COURIER_SETTLE_GRACE_MS,
            observedAt,
          );
  const [res] = await db.batch([statement]);
  return res?.meta.changes === 1;
}

/** Atomically settles a server-issued courier contract once. Retries, replays
 * and concurrent requests see the committed non-active status and pay 0 XP.
 * Pending server-observed milestones from RoomInstance are merged atomically
 * when present, and missing milestones before grace return `{ incomplete: true }`. */
export async function settleCourierContract(
  db: Db,
  userId: string,
  name: string,
  claimId: string,
  outcome: CourierResult,
  health: number,
  now: number,
  observed?: Partial<ObservedCourierMilestones>,
): Promise<
  | { state: ProgressState; rev: number; result: Outcome }
  | { incomplete: true }
  | null
  | "busy"
> {
  const week = weekOf(now);
  const oldest = week - KEEP_WEEKS;
  // Every statement below is guarded by "progress still at `from.rev`" and
  // "contract still active", so a concurrent settle or progress write makes
  // the batch a no-op and the loop re-reads.
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const from = await loadProgress(db, userId, name);
    const row = await db
      .prepare("SELECT * FROM courier_contracts WHERE id = ? AND user_id = ?")
      .bind(claimId, userId)
      .first();
    const contract = parseCourierContractRow(row);
    if (!contract) return null;
    const effective = mergeCourierMilestones(contract, observed);
    const settled = applyCourierSettle(
      from.state,
      effective,
      outcome,
      health,
      now,
    );
    if (!settled) return null;
    if ("incomplete" in settled) return { incomplete: true };
    if (settled.alreadySettled)
      return {
        state: from.state,
        rev: from.rev,
        result: { ladder: "street", gained: 0 },
      };
    const progressChanged =
      settled.state.xp.street !== from.state.xp.street ||
      settled.state.day !== from.state.day ||
      settled.state.dayXp !== from.state.dayXp;
    // No XP and no day change (failed, expired or zero-pay): close the contract
    // alone, without bumping the progress revision.
    if (!progressChanged) {
      // Guard on the milestone values we read so a concurrent drop observation
      // cannot be overwritten by an expiration write; retry to re-read instead.
      const [updated] = await db.batch([
        db
          .prepare(
            `UPDATE courier_contracts
                SET status = ?, health = ?, xp_awarded = 0, settled_at = ?,
                    pickup_observed_at = COALESCE(pickup_observed_at, ?),
                    drop_observed_at = COALESCE(drop_observed_at, ?)
              WHERE id = ? AND user_id = ? AND status = 'active'
                AND pickup_observed_at IS ?
                AND drop_observed_at IS ?`,
          )
          .bind(
            settled.status,
            health,
            now,
            effective.pickupObservedAt,
            effective.dropObservedAt,
            claimId,
            userId,
            contract.pickupObservedAt,
            contract.dropObservedAt,
          ),
      ]);
      if (updated?.meta.changes === 1)
        return {
          state: from.state,
          rev: from.rev,
          result: { ladder: "street", gained: 0 },
        };
      continue;
    }
    // Batches are transactional: weekly rows and the contract close come first,
    // each guarded by SQL conditions; the progress UPDATE (which bumps `rev`)
    // comes last and is the one whose change count tells us we won the race.
    const progressAtRev =
      "EXISTS (SELECT 1 FROM progress WHERE user_id = ? AND rev = ?)";
    const contractActive =
      "EXISTS (SELECT 1 FROM courier_contracts WHERE id = ? AND user_id = ? AND status = 'active')";
    const statements: Statement[] = [];
    if (settled.xp > 0)
      statements.push(
        db
          .prepare(
            `INSERT INTO weekly_xp (week, ladder, user_id, xp, at)
             SELECT ?, 'street', ?, ?, ? WHERE ${progressAtRev} AND ${contractActive}
             ON CONFLICT (week, ladder, user_id) DO UPDATE SET
               xp = xp + excluded.xp, at = excluded.at`,
          )
          .bind(
            week,
            userId,
            settled.xp,
            now,
            userId,
            from.rev,
            claimId,
            userId,
          ),
      );
    statements.push(
      db
        .prepare(
          `UPDATE courier_contracts
              SET status = ?, health = ?, xp_awarded = ?, settled_at = ?,
                  pickup_observed_at = COALESCE(pickup_observed_at, ?),
                  drop_observed_at = COALESCE(drop_observed_at, ?)
            WHERE id = ? AND user_id = ? AND status = 'active' AND ${progressAtRev}`,
        )
        .bind(
          settled.status,
          health,
          settled.xp,
          now,
          effective.pickupObservedAt,
          effective.dropObservedAt,
          claimId,
          userId,
          userId,
          from.rev,
        ),
    );
    const updateAt = statements.length;
    statements.push(
      db
        .prepare(
          `UPDATE progress
              SET street_xp = ?, day = ?, day_xp = ?, rev = rev + 1, updated_at = ?
            WHERE user_id = ? AND rev = ?
              AND EXISTS (SELECT 1 FROM courier_contracts
                           WHERE id = ? AND user_id = ? AND status = ? AND settled_at = ?)`,
        )
        .bind(
          settled.state.xp.street,
          settled.state.day,
          settled.state.dayXp,
          now,
          userId,
          from.rev,
          claimId,
          userId,
          settled.status,
          now,
        ),
    );
    if (settled.xp > 0)
      statements.push(
        db.prepare("DELETE FROM weekly_xp WHERE week < ?").bind(oldest),
      );
    const results = await db.batch(statements);
    if (results[updateAt]?.meta.changes === 1)
      return {
        state: settled.state,
        rev: from.rev + 1,
        result: { ladder: "street", gained: settled.xp },
      };
  }
  return "busy";
}

/** Outcome of an idempotent shift settlement attempt. */
export type ShiftSettlementOutcome =
  | {
      state: ProgressState;
      rev: number;
      result: Outcome;
      replayed: boolean;
    }
  | { cooldown: true; retryAfterMs: number }
  | null
  | "busy";

/**
 * Atomically settles a shift with an account-scoped `settlementId`. Retries
 * (including concurrent duplicates and retries after SHIFT_GAP_MS) return the
 * original ladder and XP without paying, counting, or bumping `rev` again.
 * A new shift arriving inside SHIFT_GAP_MS returns `cooldown` without burning
 * its `settlementId`, so the client can safely retain and retry it.
 */
export async function settleShiftResult(
  db: Db,
  userId: string,
  name: string,
  job: Job,
  result: ShiftResult,
  settlementId: string,
  now: number,
): Promise<ShiftSettlementOutcome> {
  if (!isShiftSettlementId(settlementId)) return null;
  const week = weekOf(now);
  const oldest = week - KEEP_WEEKS;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    await loadProgress(db, userId, name);
    // Read progress and receipt in one batch snapshot so a concurrent commit
    // can never pair a new receipt with an older progress state or revision.
    const [progressRes, receiptRes] = await db.batch([
      db.prepare("SELECT * FROM progress WHERE user_id = ?").bind(userId),
      db
        .prepare(
          "SELECT * FROM progress_shift_receipts WHERE user_id = ? AND settlement_id = ?",
        )
        .bind(userId, settlementId),
    ]);
    const from = parseProgressRow(progressRes?.results[0] ?? null);
    if (!from) throw new Error("progress row missing after load");
    const receiptRow = receiptRes?.results[0] ?? null;
    const existing = parseShiftReceiptRow(receiptRow);
    // A receipt row that fails validation is damaged data: refuse, don't repay.
    if (receiptRow && !existing) return null;
    if (existing) {
      // Same id with a different payload is a forgery or a bug, not a retry.
      if (!matchesShiftReceipt(existing, job, result)) return null;
      return {
        state: from.state,
        rev: from.rev,
        result: { ladder: existing.ladder, gained: existing.xpAwarded },
        replayed: true,
      };
    }
    const day = Math.max(dayOf(now), from.state.day);
    const checked = settleShift(from.state.shifts, job, result, day);
    if (checked.shifts === from.state.shifts) return null;
    // Too soon after the last paid shift: tell the client when to retry.
    if (now - from.state.shiftAt < SHIFT_GAP_MS)
      return {
        cooldown: true,
        retryAfterMs: SHIFT_GAP_MS - Math.max(0, now - from.state.shiftAt),
      };
    const paid = applyShift(from.state, job, result, now);
    if (!paid) return null;
    // Same ordering as `write`: receipt and weekly rows first, guarded by the
    // revision and by "no receipt yet"; the revision-bumping UPDATE last, and it
    // only applies if the matching receipt row exists.
    const progressAtRev =
      "EXISTS (SELECT 1 FROM progress WHERE user_id = ? AND rev = ?)";
    const noReceipt =
      "NOT EXISTS (SELECT 1 FROM progress_shift_receipts WHERE user_id = ? AND settlement_id = ?)";
    const statements: Statement[] = [];
    if (paid.xp > 0)
      statements.push(
        db
          .prepare(
            `INSERT INTO weekly_xp (week, ladder, user_id, xp, at)
             SELECT ?, ?, ?, ?, ? WHERE ${progressAtRev} AND ${noReceipt}
             ON CONFLICT (week, ladder, user_id) DO UPDATE SET
               xp = xp + excluded.xp, at = excluded.at`,
          )
          .bind(
            week,
            paid.ladder,
            userId,
            paid.xp,
            now,
            userId,
            from.rev,
            userId,
            settlementId,
          ),
      );
    statements.push(
      db
        .prepare(
          `INSERT INTO progress_shift_receipts
             (user_id, settlement_id, job, right_count, tips, ladder, xp_awarded, created_at)
           SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE ${progressAtRev}
           ON CONFLICT (user_id, settlement_id) DO NOTHING`,
        )
        .bind(
          userId,
          settlementId,
          job,
          result.right,
          result.tips,
          paid.ladder,
          paid.xp,
          now,
          userId,
          from.rev,
        ),
    );
    const updateAt = statements.length;
    statements.push(
      db
        .prepare(
          `UPDATE progress
              SET street_xp = ?, fame_xp = ?, hustle_xp = ?,
                  shifts = ?, shift_at = ?, day = ?, day_xp = ?,
                  rev = rev + 1, updated_at = ?
            WHERE user_id = ? AND rev = ?
              AND EXISTS (SELECT 1 FROM progress_shift_receipts
                           WHERE user_id = ? AND settlement_id = ?
                             AND job = ? AND right_count = ? AND tips = ?
                             AND ladder = ? AND xp_awarded = ? AND created_at = ?)`,
        )
        .bind(
          paid.state.xp.street,
          paid.state.xp.fame,
          paid.state.xp.hustle,
          JSON.stringify(paid.state.shifts),
          paid.state.shiftAt,
          paid.state.day,
          paid.state.dayXp,
          now,
          userId,
          from.rev,
          userId,
          settlementId,
          job,
          result.right,
          result.tips,
          paid.ladder,
          paid.xp,
          now,
        ),
    );
    if (paid.xp > 0)
      statements.push(
        db.prepare("DELETE FROM weekly_xp WHERE week < ?").bind(oldest),
      );
    const results = await db.batch(statements);
    if (results[updateAt]?.meta.changes === 1)
      return {
        state: paid.state,
        rev: from.rev + 1,
        result: { ladder: paid.ladder, gained: paid.xp },
        replayed: false,
      };
  }
  return "busy";
}
