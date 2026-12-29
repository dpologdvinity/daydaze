// The account store's sign-up, login and logout flows over a stubbed session
// (see online.harness.test.ts for why this runs in a child process).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "./online.harness.test.ts";
import { createDefaultSave, type SaveV1 } from "../../game/save.ts";
import type { Identity } from "../../net/identity.ts";

runOnlineChild(import.meta.url);

if (!IN_ONLINE_CHILD) {
  test("offline, signing in or out does nothing", async () => {
    const { account, signIn, signOut } = await import("./account.ts");
    const save = createDefaultSave("Mango");
    await signIn("login", "a", "b", save, () => assert.fail("no save update"));
    await signOut(save, () => assert.fail("no save update"));
    assert.deepEqual(account.get().note, "");
    assert.equal(account.get().busy, false);
  });
}

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { onlineSession } = await import("./session.ts");
  const { account, refreshAccount, signIn, signOut } =
    await import("./account.ts");
  const session = onlineSession();
  assert.ok(session);

  const guest: Identity = {
    id: "g1",
    name: "Guest",
    isGuest: true,
    isAdmin: false,
  };
  const mango: Identity = {
    id: "u1",
    name: "Mango",
    isGuest: false,
    isAdmin: false,
  };
  let current: Identity | null = guest;
  const calls: string[] = [];
  let signInResult:
    | { ok: true; value: Identity }
    | { ok: false; status: number; error: string } = { ok: true, value: mango };
  let storeResults: (
    | { ok: true; value: SaveV1; progressRev?: number }
    | { ok: false; status: number; error: string }
  )[] = [];
  Object.assign(session, {
    identity: () => current,
    storeSave: async () => {
      calls.push("store");
      const r = storeResults.shift();
      assert.ok(r, "unexpected storeSave");
      return r;
    },
    signIn: async (kind: string) => {
      calls.push(kind);
      if (signInResult.ok) current = signInResult.value;
      return signInResult;
    },
    signOut: async () => {
      calls.push("signOut");
      current = guest;
    },
  });

  const reset = () => {
    account.set({ me: null, cloudReady: false, busy: false, note: "" });
    current = guest;
    calls.length = 0;
    signInResult = { ok: true, value: mango };
    storeResults = [];
  };
  const withXp = (xp: number): SaveV1 => {
    const s = createDefaultSave("Mango");
    return {
      ...s,
      progression: {
        ...s.progression,
        xp: { ...s.progression.xp, street: xp },
      },
    };
  };

  test("refreshAccount keeps a loaded save for the same account only", () => {
    reset();
    refreshAccount();
    assert.equal(account.get().me?.id, "g1");
    assert.equal(account.get().cloudReady, false);
    refreshAccount(true);
    assert.equal(account.get().cloudReady, true);
    refreshAccount();
    assert.equal(account.get().cloudReady, true);
    current = mango;
    refreshAccount();
    assert.equal(account.get().cloudReady, false);
  });

  test("failed sign-ins say why, with a fallback for unknown errors", async () => {
    const cases: [string, RegExp][] = [
      ["username-taken", /taken/],
      ["wrong-credentials", /don't match/],
      ["invalid-credentials", /2 to 16/],
      ["network", /Can't reach/],
      ["teapot", /didn't go through/],
    ];
    for (const [error, note] of cases) {
      reset();
      signInResult = { ok: false, status: 400, error };
      await signIn("login", "a", "b", withXp(0), () =>
        assert.fail("no update"),
      );
      assert.match(account.get().note, note);
      assert.equal(account.get().busy, false);
    }
  });

  test("logging in stops and sets a note when the final save fails", async () => {
    reset();
    account.set({ cloudReady: true, signupPending: true });
    storeResults = [{ ok: false, status: 500, error: "boom" }];
    await signIn("login", "Mango", "pw", withXp(0), () =>
      assert.fail("no update"),
    );
    assert.deepEqual(calls, ["store"]);
    assert.match(account.get().note, /didn't save/);
    assert.equal(account.get().busy, false);
    assert.equal(account.get().signupPending, false);
    assert.equal(account.get().cloudReady, true);
    assert.equal(current?.id, "g1");
  });

  test("logging in loads the account's save instead of uploading", async () => {
    reset();
    account.set({ cloudReady: true });
    storeResults = [{ ok: true, value: withXp(0) }];
    await signIn("login", "Mango", "pw", withXp(0), () =>
      assert.fail("no update"),
    );
    // signed in already: the last changes went up first
    assert.deepEqual(calls, ["store", "login"]);
    assert.equal(account.get().note, "Welcome back, Mango.");
    assert.equal(account.get().cloudReady, false);
    assert.equal(account.get().me?.id, "u1");
  });

  test("signing up uploads the guest's progress and adopts the server's XP", async () => {
    reset();
    const server = withXp(40);
    storeResults = [
      { ok: true, value: { ...server, name: "Mango" }, progressRev: 1 },
    ];
    let state = withXp(40);
    await signIn("signup", "Mango", "pw", withXp(40), (u) => {
      state = typeof u === "function" ? u(state) : u;
    });
    assert.equal(state.name, "Mango");
    assert.equal(state.progression.xp.street, 40);
    assert.equal(account.get().cloudReady, true);
    assert.equal(
      account.get().note,
      "Welcome, Mango! Your progress is saved to your account.",
    );
  });

  test("very high guest XP is trimmed, and moved XP is kept", async () => {
    reset();
    storeResults = [{ ok: true, value: withXp(100), progressRev: 2 }];
    let state = withXp(5000);
    // XP changed while the upload was in flight: keep local, still take the name
    const moved = withXp(5001);
    await signIn("signup", "Mango", "pw", withXp(5000), (u) => {
      state = typeof u === "function" ? u(moved) : u;
    });
    assert.equal(state.progression.xp.street, 5001);
    assert.match(account.get().note, /trimmed/);

    reset();
    storeResults = [{ ok: true, value: withXp(100), progressRev: 1 }];
    await signIn("signup", "Mango", "pw", withXp(5000), (u) => {
      state = typeof u === "function" ? u(withXp(5000)) : u;
    });
    assert.equal(state.progression.xp.street, 100);
  });

  test("a stale progress revision keeps the local progression", async () => {
    reset();
    // an invalid revision is refused, so the server's XP is not adopted
    storeResults = [{ ok: true, value: withXp(7), progressRev: -1 }];
    let state = withXp(9);
    await signIn("signup", "Mango", "pw", withXp(9), (u) => {
      state = typeof u === "function" ? u(withXp(9)) : u;
    });
    assert.equal(state.progression.xp.street, 9);
  });

  test("a failed upload at sign-up still welcomes the new account", async () => {
    reset();
    storeResults = [{ ok: false, status: 500, error: "boom" }];
    let renamed = 0;
    await signIn("signup", "Mango", "pw", withXp(1), () => {
      renamed++;
    });
    // the guest copy is renamed to the new account with an empty wallet
    assert.equal(renamed, 1);
    assert.match(account.get().note, /will save on your next change/);
    assert.equal(account.get().busy, false);
  });

  test("logging out uploads first and stops if that fails", async () => {
    reset();
    await signOut(withXp(0), () => undefined);
    assert.deepEqual(calls, ["signOut"]);
    assert.equal(account.get().note, "Logged out. Playing as a guest.");
    assert.equal(account.get().me?.id, "g1");

    reset();
    account.set({ cloudReady: true });
    storeResults = [{ ok: false, status: 500, error: "boom" }];
    await signOut(withXp(0), () => undefined);
    assert.deepEqual(calls, ["store"]);
    assert.match(account.get().note, /didn't save/);

    reset();
    account.set({ cloudReady: true });
    storeResults = [{ ok: true, value: withXp(0) }];
    await signOut(withXp(0), () => undefined);
    assert.deepEqual(calls, ["store", "signOut"]);
  });
}
