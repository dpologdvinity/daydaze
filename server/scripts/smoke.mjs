// End-to-end check against a throwaway local `wrangler dev` (`npm run
// smoke:server`). It builds the client, applies D1 migrations into a temp
// directory, starts the Worker, then walks the real HTTP and WebSocket surface:
// guests, room join/move/chat, reconnects, friends, blocks, forged identity
// headers, cross-origin refusals, the OnlineSession client, accounts and saves,
// server-graded progress and boards, walk-in venues, rate limits, the static
// CSP and admin bans. Each `check` prints "ok - ..." or throws; the process
// exits 1 on any failure. Never touches Cloudflare. The temp state and the
// whole wrangler process group are always cleaned up.

import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import {
  cityPoint,
  pointOutFrom,
  WALK_INS,
} from "../../src/game/city/buildings/walkIns.ts";
import { DEFAULT_LOOK } from "../../src/game/avatar/look.ts";
import { createDefaultSave } from "../../src/game/save.ts";
import { createApi } from "../../src/net/client/api.ts";
import { OnlineSession } from "../../src/net/client/OnlineSession.ts";
import { WebSocketTransport } from "../../src/net/client/WebSocketTransport.ts";
import {
  decodeServerMessage,
  encodeClientMessage,
} from "../../src/net/networkProtocol.ts";

/** Local port for the throwaway Worker; override with SMOKE_PORT. */
const PORT = Number(process.env.SMOKE_PORT ?? 8799);
const BASE = `http://127.0.0.1:${PORT}`;
const CONFIG = "server/wrangler.jsonc";
const persist = mkdtempSync(join(tmpdir(), "daydaze-smoke-"));

/** Arguments for `spawn` running wrangler against this script's private state. */
function wrangler(args, options) {
  return [
    "npx",
    ["wrangler", ...args, "--config", CONFIG, "--persist-to", persist],
    options,
  ];
}

/** Asserts one expectation, logging it; throws to abort the run on failure. */
function check(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`ok - ${message}`);
}

/** Polls until the Worker answers (401 on /api/me with no session), up to 60 s. */
async function waitForServer() {
  for (let i = 0; i < 120; i++) {
    try {
      const response = await fetch(`${BASE}/api/me`);
      if (response.status === 401) return;
    } catch {
      // Not listening yet.
    }
    await sleep(500);
  }
  throw new Error("wrangler dev did not start within 60 s");
}

/** Creates a guest session; returns its identity plus the cookie to replay. */
async function guest(headers = {}) {
  const response = await fetch(`${BASE}/api/guest`, {
    method: "POST",
    headers,
  });
  check(response.status === 201, "POST /api/guest creates a guest");
  const cookie = response.headers.getSetCookie()[0] ?? "";
  check(
    /HttpOnly/.test(cookie) && /SameSite=Lax/.test(cookie),
    "session cookie is HttpOnly and SameSite=Lax",
  );
  const identity = await response.json();
  return { ...identity, cookie: cookie.split(";")[0] };
}

/** Opens a public room or apartment socket and collects decoded messages. */
function connect(player, headers = {}, room = "plaza", ownerId) {
  const path = ownerId ? `home/${ownerId}` : `room/${room}/1`;
  const socket = new WebSocket(`${BASE.replace("http", "ws")}/ws/${path}`, {
    headers: { Cookie: player.cookie, ...headers },
  });
  const messages = [];
  socket.addEventListener("message", (event) => {
    const message = decodeServerMessage(event.data);
    if (message) messages.push(message);
  });
  const closed = new Promise((resolve) =>
    socket.addEventListener("close", (event) => resolve(event.code)),
  );
  return new Promise((resolve, reject) => {
    socket.addEventListener("open", () =>
      resolve({ socket, messages, closed }),
    );
    socket.addEventListener("error", () => reject(new Error("socket error")));
  });
}

/** Polls `messages` for up to 5 s until one matches, then records a check. */
async function waitFor(messages, predicate, description) {
  for (let i = 0; i < 50; i++) {
    if (messages.some(predicate)) return check(true, description);
    await sleep(100);
  }
  check(false, description);
}

/** An OnlineSession wired like the browser's, with a cookie jar in place of one. */
function onlineSession() {
  let cookie = "";
  const fetchWithCookies = async (url, init) => {
    const headers = new Headers(init.headers);
    if (cookie) headers.set("Cookie", cookie);
    const response = await fetch(url, { ...init, headers });
    const set = response.headers.getSetCookie()[0];
    if (set) cookie = set.split(";")[0];
    return response;
  };
  // A constructor returning an object makes `new NodeSocket(url)` that object.
  function NodeSocket(url) {
    return new WebSocket(url, { headers: { Cookie: cookie } });
  }
  const session = new OnlineSession({
    api: createApi({ fetch: fetchWithCookies, baseUrl: BASE }),
    wsBaseUrl: BASE.replace("http", "ws"),
    openTransport: (url) =>
      new WebSocketTransport({ url, WebSocket: NodeSocket }),
  });
  const events = [];
  for (const name of ["profile", "delta", "leave", "chat"])
    session.on(name, (payload) => events.push({ name, payload }));
  return { session, events };
}

// The Worker serves dist/ as static assets, so build the app first.
const build = spawnSync("npx", ["vite", "build", "--logLevel", "warn"], {
  stdio: "inherit",
});
if (build.status !== 0) {
  rmSync(persist, { recursive: true, force: true });
  throw new Error("vite build failed");
}

const migrate = spawnSync(
  ...wrangler(["d1", "migrations", "apply", "DB", "--local"], {
    stdio: "inherit",
    env: { ...process.env, CI: "1" },
  }),
);
if (migrate.status !== 0) {
  rmSync(persist, { recursive: true, force: true });
  throw new Error("applying D1 migrations failed");
}

const server = spawn(
  ...wrangler(["dev", "--ip", "127.0.0.1", "--port", String(PORT)], {
    stdio: ["ignore", "inherit", "inherit"],
    detached: true,
  }),
);
let failed = false;
try {
  await waitForServer();
  const alice = await guest();
  const bob = await guest();
  check(alice.id !== bob.id && alice.isGuest, "guests get distinct ids");

  const a = await connect(alice);
  await waitFor(
    a.messages,
    (m) => m.type === "snapshot",
    "first player gets a snapshot",
  );
  const b = await connect(bob);
  await waitFor(
    a.messages,
    (m) => m.type === "profile" && m.id === bob.id && m.name === bob.name,
    "first player sees the second join",
  );
  await waitFor(
    b.messages,
    (m) => m.type === "profile" && m.id === alice.id,
    "second player gets the first player's profile",
  );

  b.socket.send(
    encodeClientMessage({
      type: "update",
      entity: {
        id: bob.id,
        x: 1.5,
        z: 2,
        yaw: 0.5,
        action: "walk",
        timestamp: Date.now(),
      },
    }),
  );
  await waitFor(
    a.messages,
    (m) => m.type === "delta" && m.entity.id === bob.id && m.entity.x === 1.5,
    "first player sees the second player's movement",
  );

  a.socket.send(
    encodeClientMessage({ type: "chat", text: "hello from the plaza" }),
  );
  await waitFor(
    b.messages,
    (m) =>
      m.type === "chat" &&
      m.id === alice.id &&
      m.text === "hello from the plaza",
    "second player sees the first player's chat",
  );

  const rooms = await (await fetch(`${BASE}/api/rooms/plaza`)).json();
  check(
    rooms.copies.some((copy) => copy.copy === 1 && copy.count === 2),
    "the directory counts both players in copy 1",
  );

  // Reconnecting replaces the old socket without dropping the player.
  const a2 = await connect(alice);
  check(
    (await a.closed) === 4009,
    "a reconnect closes the stale socket with 4009",
  );
  await sleep(300);
  const afterReconnect = await (await fetch(`${BASE}/api/rooms/plaza`)).json();
  check(
    afterReconnect.copies.some((copy) => copy.copy === 1 && copy.count === 2),
    "the reconnected player still counts once",
  );

  // Asking each other makes friends, who see where each other are.
  const befriend = (from, to) =>
    fetch(`${BASE}/api/friend`, {
      method: "POST",
      headers: { Cookie: from.cookie },
      body: JSON.stringify({ targetId: to.id }),
    });
  const friendsOf = async (who) =>
    (
      await fetch(`${BASE}/api/friends`, { headers: { Cookie: who.cookie } })
    ).json();
  check((await befriend(alice, bob)).status === 204, "POST /api/friend asks");
  const asked = await friendsOf(bob);
  check(
    asked.incoming.some((p) => p.id === alice.id && p.name === alice.name) &&
      asked.friends.length === 0,
    "the request waits in the other player's list",
  );
  await befriend(bob, alice);
  const mutual = await friendsOf(alice);
  check(
    mutual.friends.some(
      (f) => f.id === bob.id && f.room?.roomId === "plaza" && f.room.copy === 1,
    ),
    "friends see which room copy each other are in",
  );

  // Blocking hides the pair from each other at once.
  const block = await fetch(`${BASE}/api/block`, {
    method: "POST",
    headers: { Cookie: alice.cookie },
    body: JSON.stringify({ targetId: bob.id, roomId: "plaza", copy: 1 }),
  });
  check(block.status === 204, "POST /api/block succeeds");
  check(
    (await friendsOf(alice)).friends.length === 0,
    "a block ends the friendship",
  );
  await waitFor(
    a2.messages,
    (m) => m.type === "entity-leave" && m.id === bob.id,
    "the blocker stops seeing the blocked player",
  );
  b.socket.send(encodeClientMessage({ type: "chat", text: "can you hear me" }));
  await sleep(500);
  check(
    !a2.messages.some((m) => m.type === "chat" && m.id === bob.id),
    "a blocked player's chat never arrives",
  );

  // Identity comes from the session only: a forged header claiming admin is ignored.
  const carol = await guest();
  const forged = await connect(carol, {
    "X-Daydaze-Identity": JSON.stringify({
      id: "u_forged",
      name: "Admin",
      isGuest: false,
      isAdmin: true,
    }),
  });
  await waitFor(
    a2.messages,
    (m) => m.type === "profile" && m.id === carol.id && m.name === carol.name,
    "a forged identity header is replaced by the session's identity",
  );
  check(
    !a2.messages.some((m) => m.type === "profile" && m.id === "u_forged"),
    "the forged id never appears",
  );
  forged.socket.close();

  // Cross-site requests: a foreign Origin cannot open sockets or change state.
  const hijack = new WebSocket(
    `${BASE.replace("http", "ws")}/ws/room/plaza/1`,
    {
      headers: { Cookie: alice.cookie, Origin: "https://evil.example" },
    },
  );
  const hijackOpened = await new Promise((resolve) => {
    hijack.addEventListener("open", () => resolve(true));
    hijack.addEventListener("error", () => resolve(false));
    hijack.addEventListener("close", () => resolve(false));
  });
  check(!hijackOpened, "a cross-origin WebSocket upgrade is refused");
  const csrf = await fetch(`${BASE}/api/block`, {
    method: "POST",
    headers: { Cookie: alice.cookie, Origin: "https://evil.example" },
    body: JSON.stringify({ targetId: carol.id }),
  });
  check(
    csrf.status === 403 && (await csrf.json()).error === "bad-origin",
    "a cross-origin POST is refused",
  );
  const devOrigin = await fetch(`${BASE}/api/guest`, {
    method: "POST",
    headers: { Origin: "http://localhost:5173" },
  });
  check(devOrigin.status === 201, "the Vite dev origin is allowed");
  check(
    devOrigin.headers.get("X-Content-Type-Options") === "nosniff" &&
      devOrigin.headers.get("Cache-Control") === "no-store" &&
      devOrigin.headers.get("Referrer-Policy") === "no-referrer",
    "API responses carry security headers",
  );

  a2.socket.close();
  b.socket.close();

  // The browser client library end to end, in a room of its own.
  const one = onlineSession();
  const two = onlineSession();
  const first = await one.session.start();
  const second = await two.session.start();
  check(first?.isGuest && second?.isGuest, "OnlineSession.start makes guests");
  const joinedOne = await one.session.joinRoom("velvet-room", DEFAULT_LOOK);
  const joinedTwo = await two.session.joinRoom("velvet-room", DEFAULT_LOOK);
  check(
    joinedOne.ok && joinedTwo.ok && joinedOne.copy === joinedTwo.copy,
    "two OnlineSessions join the same Velvet Room copy",
  );
  await waitFor(
    one.events,
    ({ name, payload }) => name === "profile" && payload.id === second.id,
    "OnlineSession sees the other player join",
  );
  two.session.sendMove(1.25, 2.5, 0.75, "walk");
  await waitFor(
    one.events,
    ({ name, payload }) =>
      name === "delta" && payload.id === second.id && payload.next?.x === 1.25,
    "OnlineSession sees the other player move",
  );
  // Remote players render 100 ms behind; after that they rest where they stopped.
  await sleep(150);
  check(
    one.session.sample(second.id)?.z === 2.5,
    "OnlineSession samples the remote position",
  );
  one.session.sendChat("hi from OnlineSession");
  await waitFor(
    two.events,
    ({ name, payload }) =>
      name === "chat" &&
      payload.name === first.name &&
      payload.text === "hi from OnlineSession",
    "OnlineSession receives chat with the sender's name",
  );
  one.session.leaveRoom();
  await waitFor(
    two.events,
    ({ name, payload }) => name === "leave" && payload === first.id,
    "OnlineSession sees the other player leave",
  );
  two.session.leaveRoom();

  // Accounts: signup, save round trip, logout and login.
  const credentials = { username: "Smoke Tester", password: "correct horse" };
  const signup = await fetch(`${BASE}/api/signup`, {
    method: "POST",
    body: JSON.stringify(credentials),
  });
  check(signup.status === 201, "POST /api/signup creates an account");
  const account = signup.headers.getSetCookie()[0].split(";")[0];
  const fresh = createDefaultSave("Smoke Tester");
  const save = {
    ...fresh,
    settings: { ...fresh.settings, muted: true },
  };
  const put = await fetch(`${BASE}/api/save`, {
    method: "PUT",
    headers: { Cookie: account },
    body: JSON.stringify(save),
  });
  check(put.status === 200, "PUT /api/save stores a valid save");
  const bad = await fetch(`${BASE}/api/save`, {
    method: "PUT",
    headers: { Cookie: account },
    body: JSON.stringify({ ...save, look: { hair: "bob" } }),
  });
  check(bad.status === 400, "PUT /api/save rejects an invalid save");
  const got = await (
    await fetch(`${BASE}/api/save`, { headers: { Cookie: account } })
  ).json();
  check(got.settings.muted === true, "GET /api/save keeps the last good save");
  const logout = await fetch(`${BASE}/api/logout`, {
    method: "POST",
    headers: { Cookie: account },
  });
  check(logout.status === 204, "POST /api/logout ends the session");
  const me = await fetch(`${BASE}/api/me`, { headers: { Cookie: account } });
  check(me.status === 401, "the old cookie no longer works");
  const login = await fetch(`${BASE}/api/login`, {
    method: "POST",
    body: JSON.stringify({ ...credentials, username: "smoke tester" }),
  });
  check(
    login.status === 200,
    "POST /api/login accepts the password, case-insensitive name",
  );
  const wrong = await fetch(`${BASE}/api/login`, {
    method: "POST",
    body: JSON.stringify({ ...credentials, password: "wrong horse" }),
  });
  check(wrong.status === 401, "POST /api/login rejects a wrong password");

  // Server-owned progress: grading, caps, boards and the save override.
  const player = login.headers.getSetCookie()[0].split(";")[0];
  const api = (path, body, cookie = player) =>
    fetch(`${BASE}/api/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { Cookie: cookie },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  const progressGuest = await guest();
  check(
    (await api("progress", undefined, progressGuest.cookie)).status === 403,
    "a guest has no server progress",
  );
  const start = await (await api("progress")).json();
  check(
    start.xp.fame === 0 && start.dailyXpLeft === 5000,
    "a new account starts with no XP",
  );
  const inflated = createDefaultSave("Smoke Tester");
  inflated.progression.xp.street = 30000;
  const overridden = await fetch(`${BASE}/api/save`, {
    method: "PUT",
    headers: { Cookie: player },
    body: JSON.stringify(inflated),
  });
  check(
    overridden.status === 200 &&
      (await overridden.json()).progression.xp.street === 0,
    "an uploaded save cannot raise XP",
  );
  const scored = await (
    await api("progress/score", { game: "bowling", score: 185 })
  ).json();
  check(
    scored.grade === "S" &&
      scored.gained === 125 &&
      scored.best === true &&
      scored.xp.fame === 125,
    `the server grades a score and pays its ladder (${JSON.stringify(scored)})`,
  );
  check(
    (await api("progress/score", { game: "bowling", score: 99999 })).status ===
      422,
    "an implausible score is refused",
  );
  const board = await (await api("leaderboard/score/bowling")).json();
  check(
    board.entries[0]?.name === "Smoke Tester" &&
      board.entries[0].value === 185 &&
      board.you?.rank === 1,
    "the weekly board lists the score and the caller's rank",
  );
  const xpBoard = await (await api("leaderboard/ladder/fame")).json();
  check(
    xpBoard.entries[0]?.value === 125,
    "the weekly ladder board counts the XP the server paid",
  );
  const firstVisit = await (
    await api("progress/visit", { roomId: "plaza" })
  ).json();
  const secondVisit = await (
    await api("progress/visit", { roomId: "plaza" })
  ).json();
  check(
    firstVisit.gained === 30 && secondVisit.gained === 0,
    "a first visit pays once",
  );

  check(
    (await api("progress/title", { title: "street:5" })).status === 422,
    "an unearned title is refused",
  );
  check(
    (await api("progress/title", { title: "fame:0" })).status === 200,
    "an earned title is accepted",
  );
  // The burst is spent (6) but the bucket refills one write per 10 s, so on a
  // slow run one more may squeeze through: send a few at once and expect a 429.
  const burst = await Promise.all(
    Array.from({ length: 4 }, () =>
      api("progress/score", { game: "bowling", score: 100 }),
    ),
  );
  check(
    burst.some((response) => response.status === 429),
    "progress writes are rate limited per player",
  );
  check(
    (
      await fetch(`${BASE}/api/progress/score`, {
        method: "POST",
        headers: { Cookie: player, Origin: "https://evil.example" },
        body: JSON.stringify({ game: "bowling", score: 100 }),
      })
    ).status === 403,
    "a cross-origin progress write is refused",
  );

  // Walk-in venues: the server derives the venue from the accepted position,
  // reports it to friends and counts, and pays its visit only once she is in.
  // progress writes refill one per ten seconds; let two visit calls through
  await sleep(20_000);
  const walkIn = WALK_INS[0];
  // The server accepts only short, clear steps (a 100 m/s budget, no cutting
  // through walls), so she walks the real route: sidewalk, doorway, floor.
  const sidewalk = pointOutFrom(walkIn, 1.5);
  const doorway = walkIn.aperture.center;
  const entry = cityPoint(walkIn.floor, [
    walkIn.floor.entrance[0],
    walkIn.floor.entrance[1] - 1.6,
  ]);
  const floorCenter = cityPoint(walkIn.floor, [0, 0]);
  const walkerId = (await (await api("me")).json()).id;
  const walker = await connect({ cookie: player }, {}, "city");
  const watcher = await guest();
  await fetch(`${BASE}/api/friend`, {
    method: "POST",
    headers: { Cookie: watcher.cookie },
    body: JSON.stringify({ targetId: walkerId }),
  });
  await api("friend", { targetId: watcher.id });
  const walkTo = (x, z) =>
    walker.socket.send(
      encodeClientMessage({
        type: "update",
        entity: {
          id: walkerId,
          x,
          z,
          yaw: 0,
          action: "walk",
          timestamp: Date.now(),
        },
      }),
    );
  const watching = async () =>
    (
      await (
        await fetch(`${BASE}/api/friends`, {
          headers: { Cookie: watcher.cookie },
        })
      ).json()
    ).friends.find((f) => f.id === walkerId)?.room;
  /** Polls the friend list until she is where `ok` says, up to 5 s. */
  const watchUntil = async (ok) => {
    let seen = await watching();
    for (let i = 0; i < 50 && !ok(seen); i++) {
      await sleep(100);
      seen = await watching();
    }
    return seen;
  };
  walkTo(...sidewalk);
  const onStreet = await watchUntil((room) => room?.roomId === "city");
  check(
    onStreet?.venue === undefined &&
      (await api("progress/visit", { roomId: walkIn.venue })).status === 409 &&
      (await api("progress/event-night", { roomId: walkIn.venue })).status ===
        409,
    "on the street a friend sees no venue and walk-in visit/event-night claims are refused",
  );
  for (const step of [doorway, entry, floorCenter]) {
    walkTo(...step);
    await sleep(100);
  }
  const inside = await watchUntil((room) => room?.venue === walkIn.venue);
  check(
    inside?.roomId === "city" && inside.venue === walkIn.venue,
    "a friend's location changes as she walks into a venue, with no reconnect",
  );
  /** A walk-in claim, retried after the server's Retry-After while rate limited
   * (the street checks above spent the burst), so the check never races a timer. */
  const claimInside = async (path) => {
    let response = await api(path, { roomId: walkIn.venue });
    for (let i = 0; i < 3 && response.status === 429; i++) {
      await sleep(Number(response.headers.get("Retry-After") ?? 10) * 1000);
      response = await api(path, { roomId: walkIn.venue });
    }
    return response;
  };
  const cityListing = await (await fetch(`${BASE}/api/rooms/city`)).json();
  check(
    cityListing.copies.find((copy) => copy.copy === 1)?.venues?.[
      walkIn.venue
    ] === 1,
    "the room listing counts the venue's occupants within the city copy",
  );
  check(
    (await (await claimInside("progress/visit")).json()).gained === 30,
    "a walk-in venue's visit pays once she is inside",
  );
  check(
    (await claimInside("progress/event-night")).status === 200,
    "a walk-in venue's event-night claim is accepted once she is inside",
  );
  for (const step of [entry, doorway, sidewalk]) {
    walkTo(...step);
    await sleep(100);
  }
  const outside = await watchUntil((room) => room?.venue === undefined);
  check(
    outside?.venue === undefined,
    "walking back out clears the friend's venue",
  );
  walker.socket.close();

  // Password guessing: the 6th rapid attempt on one account is refused.
  const statuses = [];
  let retryAfter = null;
  for (let i = 0; i < 6; i++) {
    const attempt = await fetch(`${BASE}/api/login`, {
      method: "POST",
      body: JSON.stringify({
        username: "Brute Target",
        password: `guess-${i}-x`,
      }),
    });
    statuses.push(attempt.status);
    retryAfter = attempt.headers.get("Retry-After");
  }
  check(
    statuses.slice(0, 5).every((status) => status === 401) &&
      statuses[5] === 429,
    `the 6th rapid login attempt gets 429 (${statuses.join(", ")})`,
  );
  check(Number(retryAfter) >= 1, "the 429 says when to retry");

  // Static assets come from dist/ with the CSP; the API still reaches the Worker.
  const page = await fetch(`${BASE}/minigames.html`);
  const csp = page.headers.get("Content-Security-Policy") ?? "";
  check(
    page.status === 200 &&
      csp.includes("script-src 'self';") &&
      csp.includes("connect-src 'self';") &&
      csp.includes("frame-ancestors 'none'"),
    "the static app is served with the Content-Security-Policy",
  );

  // Reports and blocks are rate limited per player.
  const dave = await guest();
  // Fired at once: the bucket refills one block per 6 s, so a slow sequential
  // loop on a loaded machine would earn a 21st token and never see the 429.
  const blockStatuses = await Promise.all(
    Array.from({ length: 21 }, async (_, i) => {
      const response = await fetch(`${BASE}/api/block`, {
        method: "POST",
        headers: { Cookie: dave.cookie },
        body: JSON.stringify({ targetId: `g_target${i}` }),
      });
      return response.status;
    }),
  );
  check(
    blockStatuses.filter((status) => status === 204).length === 20 &&
      blockStatuses.filter((status) => status === 429).length === 1,
    `the 21st rapid block gets 429 (${blockStatuses.join(", ")})`,
  );
  const reportStatuses = [];
  for (let i = 0; i < 6; i++) {
    const response = await fetch(`${BASE}/api/report`, {
      method: "POST",
      headers: { Cookie: dave.cookie },
      body: JSON.stringify({
        targetId: alice.id,
        reason: "smoke test",
        roomId: "plaza",
        copy: 1,
      }),
    });
    reportStatuses.push(response.status);
  }
  check(
    reportStatuses.slice(0, 5).every((status) => status === 201) &&
      reportStatuses[5] === 429,
    `the 6th rapid report gets 429 (${reportStatuses.join(", ")})`,
  );

  // Admin ban. Last on purpose: banning a guest also bans their address. The
  // gateway reads the address from CF-Connecting-IP, which wrangler dev never
  // sets, so this guest gets its own address header and no other check shares it.
  const bannedAddress = { "CF-Connecting-IP": "203.0.113.7" };
  const adminSignup = await fetch(`${BASE}/api/signup`, {
    method: "POST",
    body: JSON.stringify({
      username: "Smoke Admin",
      password: "correct horse",
    }),
  });
  check(adminSignup.status === 201, "an admin-to-be signs up");
  const adminCookie = adminSignup.headers.getSetCookie()[0].split(";")[0];
  // Async on purpose: spawnSync would freeze this process while the dev
  // server idles, and the next keep-alive request would hit a dead socket.
  const promoted = await new Promise((resolve) =>
    spawn(
      ...wrangler(
        [
          "d1",
          "execute",
          "DB",
          "--local",
          "--command",
          "UPDATE users SET is_admin = 1 WHERE username_key = 'smoke admin'",
        ],
        { stdio: "ignore", env: { ...process.env, CI: "1" } },
      ),
    ).on("exit", (code) => resolve(code)),
  );
  check(promoted === 0, "the account is made admin with SQL on D1");
  const peek = await fetch(`${BASE}/api/admin/reports`, {
    headers: { Cookie: dave.cookie },
  });
  check(peek.status === 403, "a non-admin cannot read reports");
  const listed = await fetch(`${BASE}/api/admin/reports`, {
    headers: { Cookie: adminCookie },
  });
  const { reports } = await listed.json();
  check(
    listed.status === 200 &&
      reports.length >= 5 &&
      reports[0].target_id === alice.id,
    `an admin reads the latest reports (${reports.length})`,
  );
  const erin = await guest(bannedAddress);
  const erinSocket = await connect(erin);
  await waitFor(
    erinSocket.messages,
    (m) => m.type === "snapshot",
    "the soon-banned guest is in a room",
  );
  const banBody = JSON.stringify({ targetId: erin.id, reason: "smoke test" });
  const notAdmin = await fetch(`${BASE}/api/admin/ban`, {
    method: "POST",
    headers: { Cookie: dave.cookie },
    body: banBody,
  });
  check(notAdmin.status === 403, "a non-admin cannot ban");
  const banned = await fetch(`${BASE}/api/admin/ban`, {
    method: "POST",
    headers: { Cookie: adminCookie },
    body: banBody,
  });
  const banResult = await banned.json();
  check(
    banned.status === 200 && banResult.kicked === 1,
    `an admin ban kicks the player from their room copy (${JSON.stringify(banResult)})`,
  );
  check(
    (await erinSocket.closed) === 4003,
    "the banned socket closes with 4003",
  );
  const erinMe = await fetch(`${BASE}/api/me`, {
    headers: { Cookie: erin.cookie },
  });
  check(erinMe.status === 401, "the banned player's session is gone");
  const reentry = await fetch(`${BASE}/api/guest`, {
    method: "POST",
    headers: bannedAddress,
  });
  check(
    banResult.addressBanned && reentry.status === 403,
    "a banned guest cannot come straight back as a new guest",
  );
  // An apartment visitor can still be connected after a friendship ends.
  const owner = await guest({ "CF-Connecting-IP": "198.51.100.20" });
  const visitor = await guest({ "CF-Connecting-IP": "198.51.100.21" });
  await befriend(owner, visitor);
  await befriend(visitor, owner);
  const home = await connect(owner, {}, "apartment", owner.id);
  const layout = { ...createDefaultSave(owner.name).home, locked: false };
  home.socket.send(encodeClientMessage({ type: "home", home: layout }));
  const visiting = await connect(visitor, {}, "apartment", owner.id);
  await waitFor(
    visiting.messages,
    (m) => m.type === "home" && !m.home.locked,
    "the guest is visiting a friend's unlocked apartment",
  );
  const unfriended = await fetch(`${BASE}/api/unfriend`, {
    method: "POST",
    headers: { Cookie: owner.cookie },
    body: JSON.stringify({ targetId: visitor.id }),
  });
  check(unfriended.status === 204, "the owner ends the friendship");
  const homeBan = await fetch(`${BASE}/api/admin/ban`, {
    method: "POST",
    headers: { Cookie: adminCookie },
    body: JSON.stringify({ targetId: visitor.id, reason: "smoke test" }),
  });
  const homeBanResult = await homeBan.json();
  check(
    homeBan.status === 200 && homeBanResult.kicked === 1,
    "an admin ban counts the kick from an apartment after the friendship ends",
  );
  const closeCode = await Promise.race([visiting.closed, sleep(30_000, 0)]);
  check(
    closeCode === 4003,
    `the banned apartment visitor disconnects with 4003 (got ${closeCode})`,
  );
  home.socket.close();
} catch (error) {
  failed = true;
  console.error(error);
} finally {
  // The whole process group, so workerd children cannot outlive the script.
  try {
    process.kill(-server.pid, "SIGTERM");
  } catch {
    // Already gone.
  }
  await sleep(1000);
  try {
    process.kill(-server.pid, "SIGKILL");
  } catch {
    // Already gone.
  }
  rmSync(persist, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
