// Client courier progression settlement over a stubbed online session
// (runs in a child process via online.harness.test.ts).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { IN_ONLINE_CHILD, pretendOnline } from "./online.harness.test.ts";
import type { ApiResult } from "../../net/client/api.ts";
import type { CourierClaim, VisitOutcome } from "../../net/progress.ts";
import type { CourierResult } from "../../game/city/courier.ts";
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
    reportCourierFinish,
    reportCourierSettle,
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
}
