// (Run by accountFlow.test.ts in its own process.) Sign-up, login and logout run through the real OnlineSession against a
// scripted fake server (global fetch), so the account note, the cloud-ready
// flag and the save hand-offs are checked without a browser.
import assert from "node:assert/strict";
import { test as nodeTest } from "node:test";
import {
  createDefaultSave,
  serializeSave,
  type SaveV1,
} from "../../game/save.ts";
import type { Identity } from "../../net/identity.ts";

/** What the fake server does next; each test sets what it needs. */
const server: {
  me: Identity | null;
  guestN: number;
  next: Identity | { error: string; status: number } | null;
  put:
    "echo" | "fail" | { save: SaveV1; rev: number; beforeReply?: () => void };
  log: string[];
} = { me: null, guestN: 0, next: null, put: "echo", log: [] };

const reply = (status: number, body: unknown, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), { status, headers });

// The suite shares one process (no test isolation), so put back what it
// replaces once this file's tests finish.
const fakeFetch: typeof fetch = async (input, init) => {
  const path = String(input);
  const method = init?.method ?? "GET";
  server.log.push(`${method} ${path}`);
  if (path === "/api/me")
    return server.me ? reply(200, server.me) : reply(401, { error: "no" });
  if (path === "/api/guest") {
    server.me = {
      id: `guest${++server.guestN}`,
      name: `Guest ${server.guestN}`,
      isGuest: true,
      isAdmin: false,
    };
    return reply(200, server.me);
  }
  if (path === "/api/signup" || path === "/api/login") {
    const next = server.next;
    if (next && "error" in next)
      return reply(next.status, { error: next.error });
    if (next) server.me = next;
    return reply(200, next);
  }
  if (path === "/api/logout") {
    server.me = null;
    return reply(200, {});
  }
  if (path.startsWith("/api/save") && method === "PUT") {
    if (server.put === "fail") return reply(500, { error: "boom" });
    if (server.put === "echo") return new Response(String(init?.body));
    server.put.beforeReply?.();
    return new Response(serializeSave(server.put.save), {
      headers: { "X-Daydaze-Progress-Rev": String(server.put.rev) },
    });
  }
  return reply(404, { error: "missing" });
};
const fakeLocation = { search: "?online=1", origin: "http://test" };
Object.assign(globalThis, { location: fakeLocation });

const { account, refreshAccount, signIn, signOut } =
  await import("./account.ts");
const { onlineSession } = await import("./session.ts");
const { acceptProgressRevision } = await import("./progressRevision.ts");
// ONLINE is read when the modules load. The suite shares one process, so the
// fake location and fetch exist only while one of these tests runs.
Reflect.deleteProperty(globalThis, "location");
const test = (name: string, run: () => Promise<void>) =>
  nodeTest(name, async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fakeFetch;
    Object.assign(globalThis, { location: fakeLocation });
    try {
      await run();
    } finally {
      globalThis.fetch = originalFetch;
      Reflect.deleteProperty(globalThis, "location");
    }
  });

const alice: Identity = {
  id: "alice1",
  name: "Alice",
  isGuest: false,
  isAdmin: false,
};

/** Applies the updater signIn/signOut hands to onSave, to a given save. */
function collector(start: SaveV1) {
  let latest = start;
  return {
    onSave: (action: SaveV1 | ((s: SaveV1) => SaveV1)) => {
      latest = typeof action === "function" ? action(latest) : action;
    },
    get: () => latest,
  };
}

async function reset(): Promise<void> {
  server.me = null;
  server.next = null;
  server.put = "echo";
  server.log = [];
  const session = onlineSession();
  assert.ok(session);
  await session.start();
  refreshAccount(false);
  account.set({ busy: false, note: "" });
}

test("refreshAccount keeps the loaded save for the same account only", async () => {
  await reset();
  assert.equal(account.get().me?.isGuest, true);
  refreshAccount(true);
  assert.equal(account.get().cloudReady, true);
  refreshAccount();
  assert.equal(account.get().cloudReady, true, "same account stays ready");
  server.me = null;
  await onlineSession()?.start();
  refreshAccount();
  assert.equal(account.get().cloudReady, false, "a new identity is not ready");
});

test("a failed sign-in explains itself, with a fallback for unknown errors", async () => {
  await reset();
  const save = createDefaultSave("Guest 1");
  const out = collector(save);
  server.next = { error: "wrong-credentials", status: 401 };
  await signIn("login", "alice", "password1", save, out.onSave);
  assert.equal(account.get().note, "That name and password don't match.");
  assert.equal(account.get().busy, false);
  server.next = { error: "weird", status: 500 };
  await signIn("signup", "alice", "password1", save, out.onSave);
  assert.match(account.get().note, /didn't go through/);
});

test("login waits for the account's own save; a signed-in switch uploads first", async () => {
  await reset();
  refreshAccount(true);
  server.next = alice;
  const save = createDefaultSave("Guest 1");
  await signIn("login", "alice", "password1", save, collector(save).onSave);
  assert.ok(server.log.some((l) => l.startsWith("PUT /api/save")));
  assert.equal(account.get().note, "Welcome back, Alice.");
  assert.equal(account.get().cloudReady, false);
});

test("signup uploads the guest save and words the result", async () => {
  await reset();
  server.next = alice;
  const save = createDefaultSave("Guest 1");
  const out = collector(save);
  await signIn("signup", "alice", "password1", save, out.onSave);
  assert.equal(out.get().name, "Alice");
  assert.match(account.get().note, /saved to your account\.$/);
  assert.equal(account.get().cloudReady, true);

  // very high local XP that the server trimmed is called out
  await reset();
  server.next = alice;
  const high = createDefaultSave("Guest 1");
  high.progression.xp.hustle = 999_999;
  server.put = { save: createDefaultSave("Alice"), rev: 1 };
  await signIn("signup", "alice", "password1", high, collector(high).onSave);
  assert.match(account.get().note, /trimmed/);

  // a newer progress reply that lands during the upload wins over this ack
  await reset();
  server.next = alice;
  const local = createDefaultSave("Guest 1");
  const ack = createDefaultSave("Alice");
  ack.progression.xp.hustle = 5;
  server.put = {
    save: ack,
    rev: 1,
    beforeReply: () => acceptProgressRevision(alice.id, 9),
  };
  const stale = collector(local);
  await signIn("signup", "alice", "password1", local, stale.onSave);
  assert.deepEqual(stale.get().progression, local.progression);
});

test("signup whose upload fails still renames the guest and says so", async () => {
  await reset();
  server.next = alice;
  server.put = "fail";
  const save = { ...createDefaultSave("Guest 1"), hobbyCoins: 50 };
  const out = collector(save);
  await signIn("signup", "alice", "password1", save, out.onSave);
  assert.equal(out.get().name, "Alice");
  assert.equal(out.get().hobbyCoins, 0);
  assert.match(account.get().note, /will save on your next change/);
});

test("logout saves, signs out and forks into a guest; failures stop it", async () => {
  await reset();
  server.next = alice;
  const save = createDefaultSave("Guest 1");
  await signIn("login", "alice", "password1", save, collector(save).onSave);
  refreshAccount(true);

  // the final save is rejected: stay signed in and say so
  server.put = "fail";
  await signOut(save, collector(save).onSave);
  assert.match(account.get().note, /didn't save/);
  assert.equal(account.get().me?.isGuest, false);

  // saved: the guest fork adopts the acknowledged save
  server.put = "echo";
  const out = collector(save);
  await signOut(save, out.onSave);
  assert.equal(account.get().note, "Logged out. Playing as a guest.");
  assert.equal(account.get().me?.isGuest, true);
  assert.equal(out.get().name, account.get().me?.name);

  // not cloud-ready: nothing to store, the local save is simply renamed
  await reset();
  server.me = alice;
  await onlineSession()?.start();
  refreshAccount(false);
  const local = { ...createDefaultSave("Alice"), hobbyCoins: 5 };
  const forked = collector(local);
  await signOut(local, forked.onSave);
  assert.equal(forked.get().hobbyCoins, undefined);
  assert.equal(forked.get().name, account.get().me?.name);
});

test("logout that leaves a signed-in identity reports it", async () => {
  await reset();
  server.me = alice;
  await onlineSession()?.start();
  refreshAccount(false);
  const realFetch = globalThis.fetch;
  // the server ignores the logout, so the cookie session survives
  globalThis.fetch = async (input, init) =>
    String(input) === "/api/logout" ? reply(200, {}) : realFetch(input, init);
  try {
    await signOut(createDefaultSave("Alice"), () => undefined);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(account.get().note, "Couldn't log out. Try again in a moment.");
});

test("logout with no guest identity available still gets a generated guest name", async () => {
  await reset();
  server.me = alice;
  await onlineSession()?.start();
  refreshAccount(false);
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) =>
    String(input) === "/api/guest"
      ? reply(500, { error: "down" })
      : realFetch(input, init);
  const local = createDefaultSave("Alice");
  const forked = collector(local);
  try {
    await signOut(local, forked.onSave);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(account.get().me, null);
  assert.notEqual(forked.get().name, "Alice");
  assert.equal(account.get().note, "Logged out. Playing as a guest.");
});
