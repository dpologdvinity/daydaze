// Client courier progression settlement over a stubbed online session
// (runs in a child process via online.harness.test.ts).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { IN_ONLINE_CHILD, pretendOnline } from "./online.harness.test.ts";
import type { ApiResult } from "../../net/client/api.ts";
import type { CourierClaim, VisitOutcome } from "../../net/progress.ts";
import type { CourierResult } from "../../game/city/events/courier.ts";
import { createDefaultSave } from "../../game/save.ts";
import { adoptServerProgress } from "../../net/client/progressSync.ts";
import type { Identity } from "../../net/identity.ts";

if (!IN_ONLINE_CHILD) {
  test("runs online in a child process: progress.test.ts", () => {
    const { NODE_TEST_CONTEXT: _ctx, ...env } = process.env;
    const run = spawnSync(
      process.execPath,
      [
        "--experimental-strip-types",
        "--import",
        fileURLToPath(
          new URL("../../../scripts/register-tsx.mjs", import.meta.url),
        ),
        fileURLToPath(import.meta.url),
      ],
      {
        env: { ...env, DD_ONLINE_CHILD: "1" },
        encoding: "utf8",
        timeout: 60_000,
      },
    );
    assert.equal(
      run.status,
      0,
      `${run.error?.message ?? ""}\n${run.stdout}\n${run.stderr}`,
    );
  });
}

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => void storage.set(k, v),
      removeItem: (k: string) => void storage.delete(k),
    },
  });

  const { onlineSession } = await import("./session.ts");
  const { account } = await import("./account.ts");
  const { resetProgressRevision } = await import("./progressRevision.ts");
  const {
    flushCourierSettlements,
    flushScores,
    flushShifts,
    flushVisits,
    queueVisit,
    reportEventNights,
    reportLift,
    reportScore,
    reportAchievementClaim,
    reportTitle,
    reportCourierFinish,
    reportCityEvent,
    reportCourierSettle,
    reportShift,
    startCourierContract,
  } = await import("./progress.ts");

  const session = onlineSession();
  assert.ok(session);
  const runner: Identity = {
    id: "u_runner",
    name: "Runner",
    isGuest: false,
    isAdmin: false,
  };
  const guest: Identity = {
    id: "g_guest",
    name: "Guest",
    isGuest: true,
    isAdmin: false,
  };

  function setAccount(me: Identity | null, cloudReady = true) {
    resetProgressRevision(me?.id ?? null);
    account.set({
      me,
      cloudReady,
      busy: false,
      signupPending: false,
      note: "",
    });
  }

  test("guests never call courier start or settle endpoints", async () => {
    setAccount(guest, true);
    let calls = 0;
    const progress = session.progress;
    const origStart = progress.startCourier;
    const origSettle = progress.settleCourier;
    progress.startCourier = async () => {
      calls++;
      return { ok: false, status: 403, error: "guest-progress-is-local" };
    };
    progress.settleCourier = async () => {
      calls++;
      return { ok: false, status: 403, error: "guest-progress-is-local" };
    };
    try {
      await startCourierContract(
        0,
        1,
        200_000,
        () => assert.fail(),
        () => {},
      );
      await reportCourierSettle(
        "c_0123456789abcdef",
        "delivered",
        100,
        () => {},
      );
      assert.equal(calls, 0);
    } finally {
      progress.startCourier = origStart;
      progress.settleCourier = origSettle;
    }
  });

  test("delivery settles server XP, survives a later progress response, and deduplicates retries", async () => {
    setAccount(runner, true);
    storage.clear();
    let street = 100;
    let rev = 1;
    const settled = new Set<string>();
    const claimId = "c_0123456789abcdef";
    const progress = session.progress;
    const origStart = progress.startCourier;
    const origSettle = progress.settleCourier;
    let settleCalls = 0;
    progress.startCourier = async (): Promise<ApiResult<CourierClaim>> => ({
      ok: true,
      value: { id: claimId, drop: 1, endsAt: 300_000 },
    });
    progress.settleCourier = async (
      id: string,
      outcome: CourierResult,
      health: number,
    ): Promise<ApiResult<VisitOutcome>> => {
      settleCalls++;
      if (settleCalls === 1) return { ok: false, status: 0, error: "network" };
      const fresh = !settled.has(id);
      const gained =
        fresh && outcome === "delivered" ? Math.floor(health / 2) : 0;
      if (fresh) {
        settled.add(id);
        street += gained;
        rev++;
      }
      return {
        ok: true,
        value: {
          xp: { street, fame: 0, hustle: 0 },
          title: null,
          dailyXpLeft: 5000 - street,
          rev,
          ladder: "street",
          gained,
        },
      };
    };
    try {
      let save = createDefaultSave("Runner");
      save.progression.xp.street = 100;
      const adopt = (server: Parameters<typeof adoptServerProgress>[1]) => {
        save = adoptServerProgress(save, server);
      };

      let attached: string | null = null;
      await startCourierContract(
        0,
        1,
        250_000,
        (_endsAt, id) => {
          attached = id;
        },
        adopt,
      );
      assert.equal(attached, claimId);

      // First settle fails transiently -> persisted in localStorage.
      await reportCourierSettle(claimId, "delivered", 80, adopt);
      assert.ok(storage.get("daydaze.pendingCourier.v1"));

      // Flush retries and commits 40 Street XP (rev 2).
      await flushCourierSettlements(adopt);
      assert.equal(save.progression.xp.street, 140);
      assert.equal(storage.get("daydaze.pendingCourier.v1"), undefined);

      // Later server progress response keeps the settled Street XP.
      adopt({ xp: { street: 140, fame: 0, hustle: 0 }, title: null });
      assert.equal(save.progression.xp.street, 140);

      // Duplicate settle pays 0 extra XP.
      await reportCourierSettle(claimId, "delivered", 100, adopt);
      assert.equal(save.progression.xp.street, 140);
      assert.equal(street, 140);
    } finally {
      progress.startCourier = origStart;
      progress.settleCourier = origSettle;
    }
  });

  test("run finishing before startCourier resolves settles once the claim id arrives", async () => {
    setAccount(runner, true);
    storage.clear();
    const claimId = "c_fedcba9876543210";
    const gate: { release: () => void } = { release: () => undefined };
    const startGate = new Promise<void>((resolve) => {
      gate.release = resolve;
    });
    const settled: { id: string; outcome: CourierResult; health: number }[] =
      [];
    const progress = session.progress;
    const origStart = progress.startCourier;
    const origSettle = progress.settleCourier;
    progress.startCourier = async () => {
      await startGate;
      return { ok: true, value: { id: claimId, drop: 1, endsAt: 400_000 } };
    };
    progress.settleCourier = async (id, outcome, health) => {
      settled.push({ id, outcome, health });
      return {
        ok: true,
        value: {
          xp: { street: 40, fame: 0, hustle: 0 },
          title: null,
          dailyXpLeft: 4960,
          rev: 1,
          ladder: "street",
          gained: 40,
        },
      };
    };
    try {
      const startPromise = startCourierContract(
        0,
        1,
        350_000,
        () => assert.fail("should settle instead of attaching"),
        () => {},
      );
      reportCourierFinish(350_000, undefined, "delivered", 80, () => {});
      gate.release();
      await startPromise;
      assert.deepEqual(settled, [
        { id: claimId, outcome: "delivered", health: 80 },
      ]);
    } finally {
      progress.startCourier = origStart;
      progress.settleCourier = origSettle;
    }
  });

  test("settlements persist before send, survive cross-tab writes, and clear on final refusal", async () => {
    setAccount(runner, true);
    storage.clear();
    const claimId = "c_1111222233334444";
    const otherTabEntry = {
      accountId: "u_other_tab",
      claimId: "c_9999888877776666",
      outcome: "delivered" as const,
      health: 90,
    };
    const progress = session.progress;
    const origSettle = progress.settleCourier;
    let sawPersistedInFlight = false;
    progress.settleCourier = async (id) => {
      const raw = storage.get("daydaze.pendingCourier.v1");
      sawPersistedInFlight = typeof raw === "string" && raw.includes(id);
      // Simulate another tab persisting its own entry while our request is in flight.
      storage.set(
        "daydaze.pendingCourier.v1",
        JSON.stringify([
          { accountId: runner.id, claimId, outcome: "delivered", health: 60 },
          otherTabEntry,
        ]),
      );
      return { ok: false, status: 422, error: "refused" };
    };
    try {
      await reportCourierSettle(claimId, "delivered", 60, () => {});
      assert.equal(sawPersistedInFlight, true);
      const remaining: unknown = JSON.parse(
        storage.get("daydaze.pendingCourier.v1") ?? "[]",
      );
      assert.deepEqual(remaining, [otherTabEntry]);
    } finally {
      progress.settleCourier = origSettle;
    }
  });

  test("startCourierContract retries once on 409 not-at-pickup and route-incomplete stays queued", async () => {
    setAccount(runner, true);
    storage.clear();
    const claimId = "c_2222333344445555";
    const progress = session.progress;
    const origStart = progress.startCourier;
    const origSettle = progress.settleCourier;
    let startCalls = 0;
    progress.startCourier = async () => {
      startCalls++;
      if (startCalls === 1)
        return { ok: false, status: 409, error: "not-at-pickup" };
      return { ok: true, value: { id: claimId, drop: 1, endsAt: 500_000 } };
    };
    progress.settleCourier = async () => ({
      ok: false,
      status: 409,
      error: "route-incomplete",
    });
    try {
      let attached: string | null = null;
      await startCourierContract(
        0,
        1,
        450_000,
        (_endsAt, id) => {
          attached = id;
        },
        () => {},
      );
      assert.equal(startCalls, 2);
      assert.equal(attached, claimId);

      await reportCourierSettle(claimId, "delivered", 90, () => {});
      const persisted = storage.get("daydaze.pendingCourier.v1");
      assert.ok(typeof persisted === "string" && persisted.includes(claimId));
    } finally {
      progress.startCourier = origStart;
      progress.settleCourier = origSettle;
    }
  });

  test("startCourierContract keeps recoverable starts persisted and settles on later flush", async () => {
    setAccount(runner, true);
    storage.clear();
    const claimId = "c_3333444455556666";
    const localEndsAt = Date.now() + 150_000;
    const progress = session.progress;
    const origStart = progress.startCourier;
    const origSettle = progress.settleCourier;
    let startCalls = 0;
    const settled: { id: string; outcome: CourierResult; health: number }[] =
      [];
    progress.startCourier = async () => {
      startCalls++;
      if (startCalls <= 3)
        return { ok: false, status: 409, error: "not-at-pickup" };
      return { ok: true, value: { id: claimId, drop: 1, endsAt: localEndsAt } };
    };
    progress.settleCourier = async (id, outcome, health) => {
      settled.push({ id, outcome, health });
      return {
        ok: true,
        value: {
          xp: { street: 45, fame: 0, hustle: 0 },
          title: null,
          dailyXpLeft: 4955,
          rev: 1,
          ladder: "street",
          gained: 45,
        },
      };
    };
    try {
      await startCourierContract(
        0,
        1,
        localEndsAt,
        () => assert.fail("should settle after finish arrives"),
        () => {},
      );
      assert.equal(startCalls, 3);
      assert.ok(
        storage
          .get("daydaze.pendingCourierStarts.v1")
          ?.includes(String(localEndsAt)),
      );

      // Run finishes while the start is still queued for retry.
      reportCourierFinish(localEndsAt, undefined, "delivered", 90, () => {});
      await flushCourierSettlements(() => {});
      assert.equal(startCalls, 4);
      assert.deepEqual(settled, [
        { id: claimId, outcome: "delivered", health: 90 },
      ]);
      assert.equal(storage.get("daydaze.pendingCourierStarts.v1"), undefined);
    } finally {
      progress.startCourier = origStart;
      progress.settleCourier = origSettle;
    }
  });

  test("guests never call finishShift or persist pending shifts", async () => {
    setAccount(guest, true);
    storage.clear();
    let calls = 0;
    const progress = session.progress;
    const origShift = progress.finishShift;
    progress.finishShift = async () => {
      calls++;
      return { ok: false, status: 403, error: "guest-progress-is-local" };
    };
    try {
      await reportShift("barista", { right: 8, tips: 12 }, () => {});
      assert.equal(calls, 0);
      assert.equal(storage.get("daydaze.pendingShifts.v1"), undefined);
    } finally {
      progress.finishShift = origShift;
    }
  });

  test("shift settlement persists before send, retries with same ID across offline/cooldown/reload, and never pays twice", async () => {
    setAccount(runner, true);
    storage.clear();
    const seenIds: string[] = [];
    const settled = new Map<string, number>();
    let hustle = 0;
    let rev = 1;
    let mode: "offline" | "cooldown" | "ok" = "offline";
    let sawPersistedInFlight = false;
    const progress = session.progress;
    const origShift = progress.finishShift;
    progress.finishShift = async (
      _job,
      right,
      _tips,
      settlementId,
    ): Promise<ApiResult<VisitOutcome>> => {
      assert.ok(settlementId);
      seenIds.push(settlementId);
      const raw = storage.get("daydaze.pendingShifts.v1");
      sawPersistedInFlight =
        typeof raw === "string" && raw.includes(settlementId);
      if (mode === "offline") return { ok: false, status: 0, error: "network" };
      if (mode === "cooldown")
        return { ok: false, status: 409, error: "shift-cooldown" };
      if (!settled.has(settlementId)) {
        const gained = right * 5;
        settled.set(settlementId, gained);
        hustle += gained;
        rev++;
      }
      return {
        ok: true,
        value: {
          xp: { street: 0, fame: 0, hustle },
          title: null,
          dailyXpLeft: 5000 - hustle,
          rev,
          ladder: "hustle",
          gained: settled.get(settlementId) ?? 0,
        },
      };
    };
    try {
      let save = createDefaultSave("Runner");
      const adopt = (server: Parameters<typeof adoptServerProgress>[1]) => {
        save = adoptServerProgress(save, server);
      };

      // Invalid settlementId or counts are ignored without sending or persisting.
      await reportShift("barista", { right: 8, tips: 0 }, adopt, "bad");
      await reportShift("barista", { right: 99, tips: 0 }, adopt);
      assert.equal(seenIds.length, 0);
      assert.equal(storage.get("daydaze.pendingShifts.v1"), undefined);

      // Transient network failure keeps shift persisted in localStorage.
      await reportShift("barista", { right: 8, tips: 12 }, adopt);
      assert.equal(sawPersistedInFlight, true);
      assert.ok(storage.get("daydaze.pendingShifts.v1"));

      // Cooldown response also retains the same settlementId.
      mode = "cooldown";
      await flushShifts(adopt);
      assert.equal(seenIds.length, 2);
      assert.equal(seenIds[1], seenIds[0]);
      assert.ok(storage.get("daydaze.pendingShifts.v1"));

      // Successful retry after cooldown commits XP once and clears storage.
      mode = "ok";
      await flushShifts(adopt);
      assert.equal(seenIds.length, 3);
      assert.equal(seenIds[2], seenIds[0]);
      assert.equal(save.progression.xp.hustle, 40);
      assert.equal(storage.get("daydaze.pendingShifts.v1"), undefined);

      // Replaying the same settlementId after reload pays no extra XP.
      await reportShift("barista", { right: 8, tips: 12 }, adopt, seenIds[0]);
      assert.equal(hustle, 40);
      assert.equal(save.progression.xp.hustle, 40);
    } finally {
      progress.finishShift = origShift;
    }
  });

  test("shift queue preserves parallel-tab writes and clears only final refusals", async () => {
    setAccount(runner, true);
    storage.clear();
    const sid = "s_tab_a_0123456789";
    const otherTabEntry = {
      accountId: "u_other_tab",
      settlementId: "s_tab_b_9876543210",
      job: "patrol" as const,
      right: 8,
      tips: 0,
    };
    const progress = session.progress;
    const origShift = progress.finishShift;
    progress.finishShift = async (_job, _right, _tips, id) => {
      assert.equal(id, sid);
      // Simulate another tab writing its shift while ours is in flight.
      storage.set(
        "daydaze.pendingShifts.v1",
        JSON.stringify([
          {
            accountId: runner.id,
            settlementId: sid,
            job: "boba",
            right: 8,
            tips: 2,
          },
          otherTabEntry,
        ]),
      );
      return { ok: false, status: 422, error: "refused" };
    };
    try {
      await reportShift("boba", { right: 8, tips: 2 }, () => {}, sid);
      const remaining: unknown = JSON.parse(
        storage.get("daydaze.pendingShifts.v1") ?? "[]",
      );
      assert.deepEqual(remaining, [otherTabEntry]);
    } finally {
      progress.finishShift = origShift;
    }
  });

  test("shift queue survives storage write failures and stops flush on cooldown", async () => {
    setAccount(runner, true);
    storage.clear();
    const origSetItem = globalThis.localStorage.setItem;
    const origGetItem = globalThis.localStorage.getItem;
    const progress = session.progress;
    const origShift = progress.finishShift;
    const sent: string[] = [];
    globalThis.localStorage.getItem = () => {
      throw new Error("blocked");
    };
    globalThis.localStorage.setItem = () => {
      throw new Error("quota");
    };
    progress.finishShift = async (_job, _right, _tips, id) => {
      assert.ok(id);
      sent.push(id);
      if (sent.length <= 2) return { ok: false, status: 0, error: "network" };
      if (sent.length === 3)
        return { ok: false, status: 409, error: "shift-cooldown" };
      return {
        ok: true,
        value: {
          xp: { street: 0, fame: 0, hustle: 40 },
          title: null,
          dailyXpLeft: 4960,
          rev: 2,
          ladder: "hustle",
          gained: 40,
        },
      };
    };
    try {
      await reportShift(
        "barista",
        { right: 8, tips: 0 },
        () => {},
        "s_mem_0001",
      );
      await reportShift("ramen", { right: 8, tips: 0 }, () => {}, "s_mem_0002");
      // First flush hits cooldown on s_mem_0001 and stops before sending s_mem_0002.
      await flushShifts(() => {});
      assert.deepEqual(sent, ["s_mem_0001", "s_mem_0002", "s_mem_0001"]);
      // Next flush settles both in order.
      await flushShifts(() => {});
      assert.deepEqual(sent, [
        "s_mem_0001",
        "s_mem_0002",
        "s_mem_0001",
        "s_mem_0001",
        "s_mem_0002",
      ]);
    } finally {
      globalThis.localStorage.setItem = origSetItem;
      globalThis.localStorage.getItem = origGetItem;
      progress.finishShift = origShift;
    }
  });

  test("shift queue preserves unsaved entries when setItem fails while getItem stays readable, and serializes with Web Locks", async () => {
    setAccount(runner, true);
    storage.clear();
    const otherTabEntry = {
      accountId: "u_other_tab",
      settlementId: "s_other_stale_1",
      job: "patrol" as const,
      right: 8,
      tips: 0,
    };
    storage.set("daydaze.pendingShifts.v1", JSON.stringify([otherTabEntry]));
    const origSetItem = globalThis.localStorage.setItem;
    const origRemoveItem = globalThis.localStorage.removeItem;
    const origLocksDescriptor = Object.getOwnPropertyDescriptor(
      globalThis.navigator,
      "locks",
    );
    const progress = session.progress;
    const origShift = progress.finishShift;
    let blockWrites = true;
    let lockCalls = 0;
    let failLockAcquire = false;
    Object.defineProperty(globalThis.navigator, "locks", {
      configurable: true,
      value: {
        request: async <T>(
          name: string,
          callback: () => Promise<T> | T,
        ): Promise<T> => {
          assert.equal(name, "daydaze.pendingShifts.v1");
          lockCalls++;
          if (failLockAcquire) throw new Error("locks disabled");
          return callback();
        },
      },
    });
    globalThis.localStorage.setItem = (k: string, v: string) => {
      if (blockWrites) throw new Error("quota");
      origSetItem(k, v);
    };
    globalThis.localStorage.removeItem = (k: string) => {
      if (blockWrites) throw new Error("quota");
      origRemoveItem(k);
    };
    const sent: string[] = [];
    progress.finishShift = async (_job, _right, _tips, id) => {
      assert.ok(id);
      sent.push(id);
      if (sent.length === 1) return { ok: false, status: 0, error: "network" };
      return {
        ok: true,
        value: {
          xp: { street: 0, fame: 0, hustle: 40 },
          title: null,
          dailyXpLeft: 4960,
          rev: 2,
          ladder: "hustle",
          gained: 40,
        },
      };
    };
    try {
      // setItem fails while getItem still returns [otherTabEntry].
      await reportShift(
        "barista",
        { right: 8, tips: 0 },
        () => {},
        "s_stale_0001",
      );
      assert.ok(lockCalls >= 1);

      // Locks unavailable before running callback still falls back safely.
      failLockAcquire = true;
      await flushShifts(() => {});
      assert.deepEqual(sent, ["s_stale_0001", "s_stale_0001"]);

      // A further flush while storage still returns stale data must not re-send s_stale_0001.
      failLockAcquire = false;
      storage.set(
        "daydaze.pendingShifts.v1",
        JSON.stringify([
          otherTabEntry,
          {
            accountId: runner.id,
            settlementId: "s_stale_0001",
            job: "barista",
            right: 8,
            tips: 0,
          },
        ]),
      );
      await flushShifts(() => {});
      assert.deepEqual(sent, ["s_stale_0001", "s_stale_0001"]);

      // Once writes recover, a mutation flushes stale tracking cleanly.
      blockWrites = false;
      await reportShift(
        "boba",
        { right: 8, tips: 0 },
        () => {},
        "s_stale_0002",
      );
      const stored: unknown = JSON.parse(
        storage.get("daydaze.pendingShifts.v1") ?? "[]",
      );
      assert.deepEqual(stored, [otherTabEntry]);
    } finally {
      blockWrites = false;
      globalThis.localStorage.setItem = origSetItem;
      globalThis.localStorage.removeItem = origRemoveItem;
      progress.finishShift = origShift;
      if (origLocksDescriptor)
        Object.defineProperty(
          globalThis.navigator,
          "locks",
          origLocksDescriptor,
        );
      else Reflect.deleteProperty(globalThis.navigator, "locks");
    }
  });

  test("reportCityEvent reports whether the server accepted a car meet", async () => {
    const progress = session.progress;
    const orig = progress.joinCityEvent;
    const adopted: number[] = [];
    const adopt = (server: Parameters<typeof adoptServerProgress>[1]) => {
      adopted.push(server.xp.fame);
    };
    const reply = (fame: number): ApiResult<VisitOutcome> => ({
      ok: true,
      value: {
        xp: { street: 0, fame, hustle: 0 },
        title: null,
        dailyXpLeft: 4980,
        rev: 1,
        ladder: "fame",
        gained: 20,
      },
    });
    try {
      // signed out: nothing to send
      setAccount(null);
      assert.equal(
        await reportCityEvent({ kind: "car-meet", slot: 4 }, adopt),
        false,
      );
      // accepted: the reply is adopted
      setAccount(runner, true);
      let sent: [string, number] | null = null;
      progress.joinCityEvent = async (kind, slot) => {
        sent = [kind, slot];
        return reply(27);
      };
      assert.equal(
        await reportCityEvent({ kind: "car-meet", slot: 4 }, adopt),
        true,
      );
      assert.deepEqual(sent, ["car-meet", 4]);
      assert.deepEqual(adopted, [27]);
      // refused: nothing adopted, the caller can retry
      progress.joinCityEvent = async () => ({
        ok: false,
        status: 0,
        error: "network",
      });
      assert.equal(
        await reportCityEvent({ kind: "car-meet", slot: 4 }, adopt),
        false,
      );
      // the player switched account while the call was in flight
      progress.joinCityEvent = async () => {
        setAccount(guest, true);
        return reply(29);
      };
      setAccount(runner, true);
      assert.equal(
        await reportCityEvent({ kind: "car-meet", slot: 4 }, adopt),
        false,
      );
      assert.deepEqual(adopted, [27]);
    } finally {
      progress.joinCityEvent = orig;
    }
  });

  // ---- scores, first visits, club nights, lifts and titles -----------------
  const { prizeDesk } = await import("../ui/state/prizeDesk.ts");
  const { schedule } = await import("../../game/events/events.ts");

  /** A server reply for the progress calls below. */
  const outcome = (rev: number, gained = 10) => ({
    xp: { street: 0, fame: gained, hustle: 0 },
    title: null,
    dailyXpLeft: 4990,
    rev,
    ladder: "fame" as const,
    gained,
  });
  const scoreReply = (rev: number, capped = false) => ({
    ...outcome(rev),
    grade: "S" as const,
    best: false,
    capped,
  });

  test("achievement claim requires the same signed-in account and adopts the server receipt", async () => {
    const progress = session.progress;
    const original = progress.claimAchievement;
    const receipts: string[][] = [];
    const adopt = (result: { achievementClaims?: string[] }) =>
      void receipts.push(result.achievementClaims ?? []);
    try {
      setAccount(guest);
      assert.equal(await reportAchievementClaim("first-game", adopt), false);
      setAccount(runner);
      progress.claimAchievement = async () => ({
        ok: true,
        value: { ...outcome(1), achievementClaims: ["first-game"] },
      });
      assert.equal(await reportAchievementClaim("first-game", adopt), true);
      assert.deepEqual(receipts, [["first-game"]]);
      progress.claimAchievement = async () => ({
        ok: false,
        status: 422,
        error: "unearned",
      });
      assert.equal(await reportAchievementClaim("first-game", adopt), false);
      progress.claimAchievement = async () => {
        setAccount(guest);
        return {
          ok: true,
          value: { ...outcome(2), achievementClaims: ["first-game"] },
        };
      };
      assert.equal(await reportAchievementClaim("first-game", adopt), false);
      assert.deepEqual(receipts, [["first-game"]]);
    } finally {
      progress.claimAchievement = original;
    }
  });

  test("a finished game's score reaches the server and the prize card", async () => {
    const progress = session.progress;
    const orig = progress.submitScore;
    const adopted: number[] = [];
    const adopt = (s: { xp: { fame?: number } }) =>
      void adopted.push(s.xp.fame ?? -1);
    try {
      // signed out: nothing sent
      setAccount(null);
      await reportScore("trivia", 5, 1, adopt);
      assert.deepEqual(adopted, []);

      // accepted: adopted, and the card shows the server's XP and note
      setAccount(runner, true);
      progress.submitScore = async () => ({
        ok: true,
        value: scoreReply(1),
      });
      prizeDesk.set({ ...prizeDesk.get(), at: 7 });
      await reportScore("trivia", 5, 7, adopt);
      assert.deepEqual(adopted, [10]);
      assert.equal(prizeDesk.get().xp, 10);
      assert.match(prizeDesk.get().note, /XP left today/);

      // a newer prize owns the card: it is left alone
      prizeDesk.set({ ...prizeDesk.get(), at: 99, note: "keep" });
      await reportScore("trivia", 5, 7, adopt);
      assert.equal(prizeDesk.get().note, "keep");

      // transient failure: queued, then flushed on the next success
      prizeDesk.set({ ...prizeDesk.get(), at: 8 });
      progress.submitScore = async () => ({
        ok: false,
        status: 0,
        error: "network",
      });
      await reportScore("trivia", 6, 8, adopt);
      assert.match(prizeDesk.get().note, /Offline/);
      const sent: number[] = [];
      progress.submitScore = async (_game, score) => {
        sent.push(score);
        return { ok: true, value: scoreReply(2, true) };
      };
      prizeDesk.set({ ...prizeDesk.get(), at: 9 });
      await reportScore("trivia", 7, 9, adopt);
      await flushScores(adopt);
      assert.deepEqual(sent.slice(0, 1), [7]);
      assert.match(prizeDesk.get().note, /limit/);

      // a final refusal is not queued
      prizeDesk.set({ ...prizeDesk.get(), at: 10 });
      progress.submitScore = async () => ({
        ok: false,
        status: 422,
        error: "bad",
      });
      await reportScore("trivia", 8, 10, adopt);
      assert.match(prizeDesk.get().note, /didn't reach/);
    } finally {
      progress.submitScore = orig;
    }
  });

  test("flushScores drops other accounts' scores, keeps a transiently failed one, and stops when the account changes", async () => {
    const progress = session.progress;
    const orig = progress.submitScore;
    const adopted: number[] = [];
    const adopt = () => void adopted.push(1);
    try {
      // queue a score for the runner, then a failure
      setAccount(runner, true);
      prizeDesk.set({ ...prizeDesk.get(), at: 20 });
      progress.submitScore = async () => ({
        ok: false,
        status: 0,
        error: "network",
      });
      await reportScore("trivia", 1, 20, adopt);
      // the account switched: the runner's queued score is dropped, not sent
      setAccount({ ...runner, id: "u_other" }, true);
      let calls = 0;
      progress.submitScore = async () => {
        calls++;
        return { ok: true, value: scoreReply(3) };
      };
      await flushScores(adopt);
      assert.equal(calls, 0);
      // nothing left to flush
      await flushScores(adopt);
      assert.equal(calls, 0);
      // the account changes mid-flight: the flush stops quietly
      setAccount(runner, true);
      await reportScore("trivia", 2, 21, adopt).catch(() => {});
      progress.submitScore = async () => ({
        ok: false,
        status: 0,
        error: "network",
      });
      await reportScore("trivia", 3, 22, adopt);
      progress.submitScore = async () => {
        setAccount(guest, true);
        return { ok: true, value: scoreReply(4) };
      };
      await flushScores(adopt);
    } finally {
      progress.submitScore = orig;
    }
  });

  test("first visits queue, send, and stay queued after a transient failure", async () => {
    const progress = session.progress;
    const orig = progress.visit;
    const adopted: number[] = [];
    const adopt = () => void adopted.push(1);
    try {
      storage.clear();
      setAccount(null);
      await flushVisits(adopt, "city");
      queueVisit("karaoke");
      queueVisit("city");
      assert.ok(storage.get("daydaze.pendingVisits.v1"));
      setAccount(runner, true);
      // not in the venue yet: skipped and kept, the next visit still goes
      progress.visit = async () => ({
        ok: false,
        status: 409,
        error: "not-in-venue",
      });
      await flushVisits(adopt, "city");
      assert.ok(storage.get("daydaze.pendingVisits.v1"));
      // transient: stops, still queued
      progress.visit = async () => ({
        ok: false,
        status: 0,
        error: "network",
      });
      await flushVisits(adopt, "city");
      assert.ok(storage.get("daydaze.pendingVisits.v1"));
      // the account changes mid-call: stops without dropping
      progress.visit = async () => {
        setAccount(guest, true);
        return { ok: true, value: outcome(5) };
      };
      await flushVisits(adopt, "city");
      assert.ok(storage.get("daydaze.pendingVisits.v1"));
      // accepted: adopted and removed
      setAccount(runner, true);
      progress.visit = async () => ({ ok: true, value: outcome(6) });
      await flushVisits(adopt, "city");
      assert.equal(adopted.length, 1);
      // the walk-in venue's visit waits for its own entry
      assert.equal(storage.get("daydaze.pendingVisits.v1"), '["karaoke"]');
    } finally {
      progress.visit = orig;
    }
  });

  test("a club night's check-in is sent once, and again after a transient failure", async () => {
    const progress = session.progress;
    const orig = progress.joinEventNight;
    const adopted: number[] = [];
    const adopt = () => void adopted.push(1);
    // find a moment when some night is on at a known club
    const club = "pulse";
    let now = Date.UTC(2026, 0, 1);
    while (
      !schedule(now).some((n) => n.on && n.clubs.includes(club)) &&
      now < Date.UTC(2026, 1, 1)
    )
      now += 3_600_000;
    try {
      setAccount(runner, true);
      let calls = 0;
      progress.joinEventNight = async () => {
        calls++;
        return calls === 1
          ? { ok: false, status: 0, error: "network" }
          : { ok: true, value: outcome(7) };
      };
      await reportEventNights(club, now, adopt);
      assert.equal(calls, 1);
      await reportEventNights(club, now, adopt);
      assert.equal(calls, 2);
      assert.equal(adopted.length, 1);
      // already reported
      await reportEventNights(club, now, adopt);
      assert.equal(calls, 2);
      // an 18+ room is never reported, and a club with no night is skipped
      await reportEventNights("green-haze", now, adopt);
      await reportEventNights("apartment", now, adopt);
      assert.equal(calls, 2);
    } finally {
      progress.joinEventNight = orig;
    }
  });

  test("lifts and title picks follow the server's reply", async () => {
    const progress = session.progress;
    const origLift = progress.lift;
    const origTitle = progress.setTitle;
    const origProgress = progress.progress;
    const adopted: Array<string | null> = [];
    const adopt = (s: { title: string | null }) => void adopted.push(s.title);
    try {
      setAccount(null);
      await reportLift("gum", "corner", adopt);
      await reportTitle("street:1", adopt);
      assert.deepEqual(adopted, []);

      setAccount(runner, true);
      progress.lift = async () => ({ ok: true, value: outcome(8) });
      await reportLift("gum", "corner", adopt);
      assert.deepEqual(adopted, [null]);

      // an accepted title is adopted
      progress.setTitle = async () => ({
        ok: true,
        value: { ...outcome(9), title: "street:1" },
      });
      await reportTitle("street:1", adopt);
      assert.equal(adopted.at(-1), "street:1");

      // a refusal (422) falls back to the server's own title
      progress.setTitle = async () => ({
        ok: false,
        status: 422,
        error: "not-earned",
      });
      progress.progress = async () => ({
        ok: true,
        value: { ...outcome(10), title: "fame:0" },
      });
      await reportTitle("fame:9", adopt);
      assert.equal(adopted.at(-1), "fame:0");

      // any other failure changes nothing
      const before = adopted.length;
      progress.setTitle = async () => ({
        ok: false,
        status: 500,
        error: "boom",
      });
      await reportTitle("fame:9", adopt);
      assert.equal(adopted.length, before);

      // a newer pick supersedes one still in flight
      progress.setTitle = async () => ({
        ok: true,
        value: { ...outcome(11), title: "late" },
      });
      await Promise.all([reportTitle("a", adopt), reportTitle("b", adopt)]);
      assert.equal(adopted.filter((t) => t === "late").length, 1);
    } finally {
      progress.lift = origLift;
      progress.setTitle = origTitle;
      progress.progress = origProgress;
    }
  });
}
