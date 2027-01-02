// Client side of server-owned progress: adopting the server's totals, retrying
// a busy server, the notes a score shows, and the board reset countdown.
import { newContractSession } from "../../game/economy/contractSession.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { PRIZE_TABLES } from "../../game/economy/prizes.ts";
import { WALK_INS } from "../../game/city/buildings/walkIns.ts";
import { createDefaultSave } from "../../game/save.ts";
import type { ScoreOutcome } from "../progress.ts";
import type { ApiResult } from "./api.ts";
import {
  adoptServerProgress,
  createProgressRevisionGate,
  boardChoice,
  boardValue,
  dequeueCourierSettle,
  dequeueScore,
  dequeueShift,
  enqueueCourierSettle,
  enqueueScore,
  enqueueShift,
  isTransient,
  MAX_PENDING_COURIER,
  MAX_PENDING_SCORES,
  NOT_IN_VENUE,
  retryBusy,
  scoreNote,
  visitsToSend,
  weekCountdown,
  type PendingCourierSettle,
  type PendingScore,
  type PendingShift,
} from "./progressSync.ts";

const outcome: ScoreOutcome = {
  xp: { street: 5, fame: 300, hustle: 0 },
  title: null,
  dailyXpLeft: 4900,
  grade: "A",
  ladder: "fame",
  gained: 70,
  best: false,
  capped: false,
};

test("the server's XP replaces the local XP, and the save keeps everything else", () => {
  const save = createDefaultSave("Mo");
  save.progression.xp = { street: 900, fame: 0, hustle: 0 };
  save.progression.events = { "disco-night": 123 };
  const next = adoptServerProgress(save, {
    xp: { street: 5, fame: 300, hustle: 0 },
    title: null,
  });
  assert.deepEqual(next.progression.xp, { street: 5, fame: 300, hustle: 0 });
  assert.deepEqual(next.progression.events, save.progression.events);
  assert.equal(next.coins, save.coins);
});

test("a save that already matches the server is returned as is, so no sync loop starts", () => {
  const save = createDefaultSave("Mo");
  assert.equal(
    adoptServerProgress(save, { xp: save.progression.xp, title: null }),
    save,
  );
});

test("a title the server's XP has not earned is dropped", () => {
  const save = createDefaultSave("Mo");
  const earned = adoptServerProgress(save, {
    xp: { street: 0, fame: 300, hustle: 0 },
    title: "fame:1",
  });
  assert.equal(earned.progression.title, "fame:1");
  const unearned = adoptServerProgress(save, {
    xp: { street: 0, fame: 0, hustle: 0 },
    title: "fame:3",
  });
  assert.equal(unearned.progression.title, null);
});

test("a busy server is retried, anything else is returned at once", async () => {
  const busy: ApiResult<number> = { ok: false, status: 409, error: "busy" };
  let calls = 0;
  const waits: number[] = [];
  const result = await retryBusy(
    () => Promise.resolve(++calls < 3 ? busy : { ok: true as const, value: 7 }),
    (ms) => {
      waits.push(ms);
      return Promise.resolve();
    },
  );
  assert.deepEqual(result, { ok: true, value: 7 });
  assert.equal(calls, 3);
  assert.equal(waits.length, 2);

  calls = 0;
  const refused = await retryBusy(
    () => {
      calls++;
      return Promise.resolve<ApiResult<number>>({
        ok: false,
        status: 422,
        error: "refused",
      });
    },
    () => Promise.resolve(),
  );
  assert.equal(refused.ok, false);
  assert.equal(calls, 1);
});

test("a server that stays busy gives up after the last try", async () => {
  let calls = 0;
  const result = await retryBusy(
    () => {
      calls++;
      return Promise.resolve<ApiResult<number>>({
        ok: false,
        status: 409,
        error: "busy",
      });
    },
    () => Promise.resolve(),
  );
  assert.equal(result.ok, false);
  assert.equal(calls, 3);
});

test("a score's note says how much XP is left today, or that the cap was hit", () => {
  assert.equal(scoreNote({ ok: true, value: outcome }), "4,900 XP left today");
  assert.equal(
    scoreNote({
      ok: true,
      value: { ...outcome, capped: true, gained: 0, dailyXpLeft: 0 },
    }),
    "Daily XP limit reached",
  );
});

test("a score the server did not take says so without losing the local result", () => {
  const fail = (status: number, error: string) =>
    scoreNote({ ok: false, status, error });
  assert.match(fail(0, "network"), /offline/i);
  assert.match(fail(429, "rate-limited"), /slow down/i);
  assert.match(fail(422, "refused"), /weekly board/i);
  assert.match(fail(500, "http-500"), /weekly board/i);
});

test("the reset countdown counts days, then hours, then minutes", () => {
  const min = 60_000;
  const hour = 60 * min;
  const day = 24 * hour;
  assert.equal(weekCountdown(3 * day + 5 * hour + 10 * min, 0), "3d 5h");
  assert.equal(weekCountdown(5 * hour + 10 * min, 0), "5h 10m");
  assert.equal(weekCountdown(7 * min + 30_000, 0), "8m");
  assert.equal(weekCountdown(1000, 0), "under a minute");
  assert.equal(weekCountdown(0, 5000), "under a minute");
});

test("board values show as a game's own score format, or as XP", () => {
  assert.equal(boardValue({ ladder: "fame" }, 1234), "1,234 XP");
  assert.equal(
    boardValue({ game: "bowling" }, 150),
    PRIZE_TABLES.bowling.format(150),
  );
});

test("a board picker value names a ladder or a game, and nothing else", () => {
  assert.deepEqual(boardChoice("ladder:fame"), { ladder: "fame" });
  assert.deepEqual(boardChoice("game:bowling"), { game: "bowling" });
  for (const bad of ["", "fame", "ladder:bowling", "game:fame", "x:y", "game:"])
    assert.equal(boardChoice(bad), null, bad);
});

test("a dead network, a busy or rate limited server and a server error are worth retrying later", () => {
  for (const status of [0, 409, 429, 500, 503])
    assert.equal(
      isTransient({ ok: false, status, error: "x" }),
      true,
      `${status}`,
    );
  for (const status of [400, 403, 404, 422])
    assert.equal(
      isTransient({ ok: false, status, error: "x" }),
      false,
      `${status}`,
    );
});

test("queued scores are bounded and drop the oldest entry when full", () => {
  let queue: PendingScore[] = [];
  for (let i = 0; i < MAX_PENDING_SCORES + 3; i++) {
    queue = enqueueScore(queue, {
      accountId: "acc-1",
      game: "bowling",
      score: 100 + i,
    });
  }
  assert.equal(queue.length, MAX_PENDING_SCORES);
  assert.equal(queue[0]?.score, 103);
  assert.equal(queue[queue.length - 1]?.score, 100 + MAX_PENDING_SCORES + 2);
  assert.deepEqual(
    enqueueScore(queue, { accountId: "acc-1", game: "bowling", score: 1 }, 0),
    [],
  );
});

test("dequeueScore removes by identity so concurrent eviction does not drop another score", () => {
  let queue: PendingScore[] = [];
  for (let i = 0; i < MAX_PENDING_SCORES; i++) {
    queue = enqueueScore(queue, {
      accountId: "acc-1",
      game: "bowling",
      score: i,
    });
  }
  const first = queue[0];
  assert.ok(first);
  // Concurrent enqueue evicts `first` while it is in flight.
  queue = enqueueScore(queue, {
    accountId: "acc-1",
    game: "bowling",
    score: 999,
  });
  const after = dequeueScore(queue, first);
  assert.equal(after.length, MAX_PENDING_SCORES);
  assert.equal(after[0]?.score, 1);
  assert.equal(after[after.length - 1]?.score, 999);
});

test("a 409 that is not busy is not retried", async () => {
  let calls = 0;
  const result = await retryBusy(
    () => {
      calls++;
      return Promise.resolve<ApiResult<number>>({
        ok: false,
        status: 409,
        error: NOT_IN_VENUE,
      });
    },
    () => Promise.resolve(),
  );
  assert.equal(result.ok, false);
  assert.equal(calls, 1);
});

test("a walk-in venue's queued visit waits for her to be inside and never blocks the rest", () => {
  const venue = WALK_INS[0]?.venue;
  assert.ok(venue);
  // on the street the walk-in's visit is held back; the plain place goes
  assert.deepEqual(visitsToSend([venue, "plaza"], "city"), ["plaza"]);
  // inside it, both go, in queue order
  assert.deepEqual(visitsToSend([venue, "plaza"], venue), [venue, "plaza"]);
  assert.deepEqual(visitsToSend([], venue), []);
});

test("account progress adopts durable hobby claims and keeps them across older reply shapes", () => {
  const save = createDefaultSave("Mango Fan");
  const next = adoptServerProgress(save, {
    xp: { street: 0, fame: 0, hustle: 20 },
    title: null,
    hobbies: ["farm:carrot:1"],
  });
  assert.deepEqual(next.progression.hobbies, ["farm:carrot:1"]);
  const updated = adoptServerProgress(next, {
    xp: { street: 0, fame: 0, hustle: 40 },
    title: null,
  });
  assert.deepEqual(updated.progression.hobbies, ["farm:carrot:1"]);
});

test("an older hobby progress reply cannot remove XP for a confirmed claim", () => {
  const saved = adoptServerProgress(createDefaultSave("Mango Fan"), {
    xp: { street: 0, fame: 0, hustle: 70 },
    title: null,
    hobbies: ["farm:carrot:1", "farm:carrot:rare"],
  });
  assert.equal(
    adoptServerProgress(saved, {
      xp: { street: 0, fame: 0, hustle: 20 },
      title: null,
      hobbies: ["farm:carrot:1"],
    }),
    saved,
  );
});

test("a legacy progress reply cannot erase a confirmed crop reward", () => {
  const save = createDefaultSave("Mango Fan");
  const paid = adoptServerProgress(save, {
    xp: { street: 0, fame: 0, hustle: 70 },
    title: null,
    hobbies: ["farm:carrot:1", "farm:carrot:rare"],
  });
  assert.equal(
    adoptServerProgress(paid, {
      xp: { street: 0, fame: 0, hustle: 0 },
      title: null,
    }),
    paid,
  );
});

test("out-of-order account replies with identical claims preserve newer XP", () => {
  const save = { ...createDefaultSave("Mango Fan"), hobbyCoins: 0 };
  const current = adoptServerProgress(save, {
    xp: { street: 30, fame: 0, hustle: 70 },
    title: null,
    hobbies: ["farm:carrot:1"],
  });
  const newer = adoptServerProgress(current, {
    xp: { street: 15, fame: 20, hustle: 25 },
    title: null,
    hobbies: ["farm:carrot:1"],
  });
  assert.deepEqual(newer.progression.xp, { street: 30, fame: 20, hustle: 70 });
  assert.deepEqual(newer.progression.hobbies, ["farm:carrot:1"]);
});

test("progress revision gate adopts only newest server revision and resets on account switch", () => {
  const gate = createProgressRevisionGate();
  // Unversioned reply works before any server revision is observed.
  assert.equal(gate.accept("acc-a", undefined), true);
  // First committed revision (rev 3) wins; older rev 2 arriving later is rejected.
  assert.equal(gate.accept("acc-a", 3), true);
  assert.equal(gate.currentRev(), 3);
  assert.equal(gate.accept("acc-a", 2), false);
  // Same revision stays accepted (idempotent no-op or GET /api/progress).
  assert.equal(gate.accept("acc-a", 3), true);
  // Reverse server-processing order: higher revision rev 4 is adopted.
  assert.equal(gate.accept("acc-a", 4), true);
  // Once versioned, unversioned replies cannot regress state.
  assert.equal(gate.accept("acc-a", undefined), false);
  // Corrupt revisions are rejected.
  assert.equal(gate.accept("acc-a", -1), false);
  assert.equal(gate.accept("acc-a", 4.5), false);
  // Switching accounts resets the floor so acc-b starting at rev 0 is accepted.
  assert.equal(gate.accept("acc-b", 0), true);
  assert.equal(gate.currentRev(), 0);
  gate.reset();
  assert.equal(gate.currentRev(), null);
});

test("queued courier settlements dedupe by account and claimId, stay bounded, and dequeue by identity", () => {
  let queue: PendingCourierSettle[] = [];
  const first: PendingCourierSettle = {
    accountId: "acc-1",
    claimId: "c_00000001",
    outcome: "delivered",
    health: 80,
  };
  queue = enqueueCourierSettle(queue, first);
  // Duplicate claimId for same account replaces/dedupes instead of growing.
  const updated: PendingCourierSettle = { ...first, health: 75 };
  queue = enqueueCourierSettle(queue, updated);
  assert.equal(queue.length, 1);
  assert.equal(queue[0]?.health, 75);
  assert.deepEqual(enqueueCourierSettle(queue, first, 0), []);
  // Fill past bound -> oldest evicted.
  for (let i = 0; i < MAX_PENDING_COURIER + 2; i++) {
    queue = enqueueCourierSettle(queue, {
      accountId: "acc-1",
      claimId: `c_fill_${String(i).padStart(4, "0")}`,
      outcome: "delivered",
      health: 100,
    });
  }
  assert.equal(queue.length, MAX_PENDING_COURIER);
  assert.equal(queue[0]?.claimId, "c_fill_0002");
  const head = queue[0];
  assert.ok(head);
  assert.equal(
    dequeueCourierSettle(queue, head).length,
    MAX_PENDING_COURIER - 1,
  );
});

test("queued shifts preserve immutable payload on duplicate ID, never evict unpaid work, and dequeue by identity", () => {
  let queue: PendingShift[] = [];
  const first: PendingShift = {
    accountId: "acc-1",
    settlementId: "s_00000001",
    job: "barista",
    right: 8,
    tips: 5,
  };
  queue = enqueueShift(queue, first);
  // Duplicate settlementId for the same account keeps the original payload.
  queue = enqueueShift(queue, { ...first, job: "patrol", right: 1, tips: 0 });
  assert.equal(queue.length, 1);
  assert.equal(queue[0]?.job, "barista");
  assert.equal(queue[0]?.right, 8);
  for (let i = 0; i < 25; i++) {
    queue = enqueueShift(queue, {
      accountId: "acc-1",
      settlementId: `s_fill_${String(i).padStart(4, "0")}`,
      job: "boba",
      right: 8,
      tips: 0,
    });
  }
  assert.equal(queue.length, 26);
  assert.equal(queue[0]?.settlementId, "s_00000001");
  assert.equal(queue[25]?.settlementId, "s_fill_0024");
  const head = queue[0];
  assert.ok(head);
  assert.equal(dequeueShift(queue, head).length, 25);
});

test("authoritative contracts update even when XP and title are unchanged", () => {
  const save = createDefaultSave("Mango Fan");
  const contracts = newContractSession(42);
  const reply = { xp: save.progression.xp, title: null, contracts };
  const next = adoptServerProgress(save, reply);
  assert.deepEqual(next.contracts, contracts);
  assert.equal(adoptServerProgress(next, reply), next);
  assert.equal(adoptServerProgress(next, { xp: reply.xp, title: null }), next);
});
