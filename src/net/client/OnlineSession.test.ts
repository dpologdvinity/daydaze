// The online session: start uses the existing session or becomes a guest, an
// unreachable server goes offline, joining picks a copy, and full or banned closes end the join.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  clockSynced,
  resetServerClock,
  wallSeconds,
} from "../../game/core/clock.ts";
import { DEFAULT_LOOK } from "../../game/avatar/look.ts";
import { ROOMS } from "../../game/rooms.ts";
import {
  decodeClientMessage,
  encodeServerMessage,
  type ClientMessage,
  type EntityDelta,
  type ServerMessage,
} from "../networkProtocol.ts";
import { createApi, type Fetch } from "./api.ts";
import { FakeSocket, FakeTimers } from "./fakes.ts";
import {
  HEARTBEAT_MS,
  MOVE_INTERVAL_MS,
  OnlineSession,
  type SessionStatus,
} from "./OnlineSession.ts";
import { WebSocketTransport } from "./WebSocketTransport.ts";

const me = {
  id: "g_me",
  name: "MangoGuest1000",
  isGuest: true,
  isAdmin: false,
};
const other = { id: "g_other", name: "PeachyBloom2000" };
const otherLook = { ...DEFAULT_LOOK, hairStyle: "buns" };

type Routes = Record<
  string,
  (init?: RequestInit) => Response | Promise<Response>
>;
const json = (body: unknown, status = 200) => Response.json(body, { status });
const listing = (pick = 1, copies = [{ copy: 1, count: 0, full: false }]) =>
  json({ copies, pick });

function setup(routes: Routes = {}) {
  const timers = new FakeTimers();
  const fetch: Fetch = async (url, init) => {
    const route = routes[`${init.method} ${url}`];
    if (route) return route(init);
    if (url === "/api/me") return json(me);
    if (url.startsWith("/api/rooms/")) return listing();
    return json({ error: "not-found" }, 404);
  };
  const session = new OnlineSession({
    api: createApi({ fetch }),
    wsBaseUrl: "ws://game",
    openTransport: (url) =>
      new WebSocketTransport({
        url,
        WebSocket: FakeSocket,
        schedule: timers.schedule,
        random: () => 0.5,
      }),
    now: () => timers.now,
    schedule: timers.schedule,
  });
  const statuses: SessionStatus[] = [];
  session.on("status", (status) => statuses.push(status));
  return { session, timers, statuses };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));
const sentBy = (socket: FakeSocket): ClientMessage[] =>
  socket.sent.flatMap((raw) => {
    const message = decodeClientMessage(raw);
    return message ? [message] : [];
  });
const serve = (socket: FakeSocket, message: ServerMessage) =>
  socket.receive(encodeServerMessage(message));
const snapshot = (
  entities: EntityDelta[] = [],
  time?: number,
): ServerMessage => ({
  type: "snapshot",
  roomId: "plaza",
  entities,
  ...(time !== undefined && { time }),
});
const entity = (x: number, timestamp = 0) => ({
  id: other.id,
  x,
  z: 0,
  yaw: 0,
  action: "walk",
  timestamp,
});

/** Starts, joins the plaza and answers with a snapshot. */
async function joined(routes?: Routes) {
  const context = setup(routes);
  await context.session.start();
  const join = context.session.joinRoom("plaza", DEFAULT_LOOK);
  await flush();
  const socket = FakeSocket.latest();
  socket.open();
  serve(socket, snapshot());
  assert.deepEqual(await join, { ok: true, copy: 1 });
  return { ...context, socket };
}

beforeEach(() => {
  FakeSocket.instances = [];
});

test("start uses the existing session, else becomes a guest", async () => {
  const signedIn = setup();
  assert.deepEqual(await signedIn.session.start(), me);
  assert.equal(signedIn.session.status(), "ready");

  const guest = { ...me, id: "g_new" };
  const fresh = setup({
    "GET /api/me": () => json({ error: "no-session" }, 401),
    "POST /api/guest": () => json(guest, 201),
  });
  assert.deepEqual(await fresh.session.start(), guest);
  assert.deepEqual(fresh.session.identity(), guest);
});

test("when the server is unreachable the session goes offline", async () => {
  const down = () => {
    throw new TypeError("fetch failed");
  };
  const { session, statuses } = setup({
    "GET /api/me": down,
    "POST /api/guest": down,
  });
  assert.equal(await session.start(), null);
  assert.deepEqual(statuses, ["offline"]);
  assert.deepEqual(await session.joinRoom("plaza", DEFAULT_LOOK), {
    ok: false,
    reason: "offline",
  });
  assert.equal(FakeSocket.instances.length, 0);
});

test("joining connects to the picked copy with the look and announces the spawn", async () => {
  const { session, socket, statuses } = await joined();
  const url = new URL(socket.url);
  assert.equal(url.origin + url.pathname, "ws://game/ws/room/plaza/1");
  assert.deepEqual(
    JSON.parse(url.searchParams.get("look") ?? ""),
    DEFAULT_LOOK,
  );
  const [join] = sentBy(socket);
  assert.equal(join.type, "join");
  assert.ok(join.type === "join");
  assert.equal(join.entity.id, me.id);
  assert.deepEqual(
    [join.entity.x, join.entity.z],
    [...ROOMS.plaza.spawn.position],
  );
  assert.deepEqual(join.look, DEFAULT_LOOK);
  assert.equal(session.status(), "open");
  assert.deepEqual(statuses, ["ready", "connecting", "open"]);
  assert.equal(session.room()?.copy, 1);
});

test("a full copy (4001) moves on to the next copy with space", async () => {
  const { session } = setup({
    "GET /api/rooms/plaza": () =>
      listing(2, [
        { copy: 1, count: 60, full: true },
        { copy: 2, count: 59, full: false },
        { copy: 3, count: 10, full: false },
      ]),
  });
  await session.start();
  const join = session.joinRoom("plaza", DEFAULT_LOOK);
  await flush();
  assert.match(FakeSocket.latest().url, /\/plaza\/2\?/);
  FakeSocket.latest().open();
  FakeSocket.latest().drop(4001);
  await flush();
  assert.match(FakeSocket.latest().url, /\/plaza\/3\?/);
  FakeSocket.latest().open();
  FakeSocket.latest().drop(4001);
  await flush();
  // Every listed copy filled up meanwhile: open a new one.
  assert.match(FakeSocket.latest().url, /\/plaza\/4\?/);
  FakeSocket.latest().open();
  serve(FakeSocket.latest(), snapshot());
  assert.deepEqual(await join, { ok: true, copy: 4 });
});

test("banned and invalid closes end the join with a reason", async () => {
  for (const [code, reason] of [
    [4003, "banned"],
    [4000, "invalid"],
  ] as const) {
    FakeSocket.instances = [];
    const { session } = setup();
    await session.start();
    const join = session.joinRoom("plaza", DEFAULT_LOOK);
    await flush();
    FakeSocket.latest().open();
    FakeSocket.latest().drop(code);
    assert.deepEqual(await join, { ok: false, reason });
    assert.equal(session.status(), "closed");
  }
});

test("remote players follow snapshots, profiles, deltas and leaves", async () => {
  const { session, socket, timers } = await joined();
  const events: string[] = [];
  session.on("snapshot", () => events.push("snapshot"));
  session.on("profile", (player) => events.push(`profile:${player.name}`));
  session.on("delta", (player) => events.push(`delta:${player.next?.x}`));
  session.on("leave", (id) => events.push(`leave:${id}`));
  session.on("chat", ({ name, text }) => events.push(`chat:${name}:${text}`));
  session.on("emote", ({ id, emote }) => events.push(`emote:${id}:${emote}`));

  serve(socket, snapshot([entity(0, 5)]));
  serve(socket, {
    type: "profile",
    roomId: "plaza",
    ...other,
    look: otherLook,
  });
  timers.advance(100);
  serve(socket, { type: "delta", roomId: "plaza", entity: entity(10, 9) });
  // Our own echo and corrupt frames are ignored.
  serve(socket, {
    type: "delta",
    roomId: "plaza",
    entity: { ...entity(99), id: me.id },
  });
  socket.receive("{not json");
  serve(socket, { type: "chat", roomId: "plaza", id: other.id, text: "hey" });
  serve(socket, {
    type: "emote",
    roomId: "plaza",
    id: other.id,
    emote: "wave",
  });

  const player = session.remotePlayers.get(other.id);
  assert.equal(player?.name, other.name);
  assert.deepEqual(player?.look, otherLook);
  assert.equal(session.remotePlayers.has(me.id), false);
  // Rendered 100 ms behind, halfway between the two received positions.
  assert.equal(session.sample(other.id, 150)?.x, 5);
  assert.equal(session.sample(other.id, 1000)?.x, 10);

  serve(socket, { type: "entity-leave", roomId: "plaza", id: other.id });
  assert.equal(session.remotePlayers.size, 0);
  assert.equal(session.sample(other.id), null);
  assert.deepEqual(events, [
    "snapshot",
    `profile:${other.name}`,
    "delta:10",
    `chat:${other.name}:hey`,
    `emote:${other.id}:wave`,
    `leave:${other.id}`,
  ]);
});

test("a profile with a look outside the catalog keeps the name but not the look", async () => {
  const { session, socket } = await joined();
  serve(socket, {
    type: "profile",
    roomId: "plaza",
    ...other,
    look: { hair: "bob" },
  });
  assert.equal(session.remotePlayers.get(other.id)?.name, other.name);
  assert.equal(session.remotePlayers.get(other.id)?.look, null);
});

test("movement is throttled below the server limit and always sends the latest", async () => {
  const { session, socket, timers } = await joined();
  socket.sent.length = 0;
  for (let i = 0; i < 5; i++) session.sendMove(i, 0, 0, "walk");
  assert.equal(sentBy(socket).length, 1);
  timers.advance(MOVE_INTERVAL_MS);
  const updates = sentBy(socket);
  assert.equal(updates.length, 2);
  assert.ok(updates[1].type === "update" && updates[1].entity.x === 4);

  socket.sent.length = 0;
  for (let t = 0; t < 1000; t += 16) {
    session.sendMove(t / 100, 0, 0, "walk");
    timers.advance(16);
  }
  timers.advance(MOVE_INTERVAL_MS);
  const perSecond = sentBy(socket).length;
  assert.ok(perSecond >= 10 && perSecond <= 13, `${perSecond}`);
  assert.equal(MOVE_INTERVAL_MS >= 1000 / 15, true);

  assert.equal(session.sendMove(NaN, 0, 0, "walk"), false);
});

test("a standing player resends her pose every heartbeat until she leaves (#1426)", async () => {
  const { session, socket, timers } = await joined();
  socket.sent.length = 0;
  session.sendMove(3, 4, 1, "idle");
  assert.equal(sentBy(socket).length, 1);
  timers.advance(HEARTBEAT_MS);
  const beats = sentBy(socket);
  assert.equal(beats.length, 2);
  assert.ok(beats[1].type === "update" && beats[1].entity.x === 3);
  timers.advance(HEARTBEAT_MS);
  assert.equal(sentBy(socket).length, 3);
  session.leaveRoom();
  timers.advance(HEARTBEAT_MS * 3);
  assert.equal(sentBy(socket).length, 3);
});

test("a dropped socket reconnects and re-announces the latest position", async () => {
  const { session, socket, timers, statuses } = await joined();
  session.sendMove(3, 4, 1, "idle");
  serve(socket, snapshot([entity(0)]));
  socket.drop(1006);
  assert.equal(session.status(), "reconnecting");
  timers.advance(1000);
  const next = FakeSocket.latest();
  assert.notEqual(next, socket);
  next.open();
  const [join] = sentBy(next);
  assert.ok(join.type === "join");
  assert.deepEqual([join.entity.x, join.entity.z, join.entity.yaw], [3, 4, 1]);
  serve(next, snapshot());
  assert.equal(session.remotePlayers.size, 0);
  assert.deepEqual(statuses.slice(-2), ["reconnecting", "open"]);
});

test("look, chat and emote go out only while connected and only when valid", async () => {
  const offline = setup();
  await offline.session.start();
  assert.equal(offline.session.sendChat("hi"), false);

  const { session, socket } = await joined();
  socket.sent.length = 0;
  assert.equal(session.setLook(otherLook), true);
  assert.equal(session.setLook({ hair: "bob" }), false);
  assert.equal(session.sendChat("hello"), true);
  assert.equal(session.sendChat("x".repeat(121)), false);
  assert.equal(session.sendEmote("wave"), true);
  assert.deepEqual(
    sentBy(socket).map((m) => m.type),
    ["join", "chat", "emote"],
  );
  const [join] = sentBy(socket);
  assert.ok(join.type === "join" && join.look.hairStyle === "buns");
});

test("street notes go out while connected and come in as street events", async () => {
  const { session, socket } = await joined();
  const seen: string[] = [];
  session.on("street", ({ id, data }) => seen.push(`${id}:${data}`));
  socket.sent.length = 0;
  assert.equal(session.sendStreet("{}"), true);
  assert.equal(session.sendStreet("x".repeat(201)), false);
  assert.deepEqual(sentBy(socket), [{ type: "street", data: "{}" }]);
  serve(socket, { type: "street", roomId: "plaza", id: other.id, data: "{}" });
  assert.deepEqual(seen, [`${other.id}:{}`]);
});

test("fashion show walk, vote, tally and verdict messages flow through OnlineSession", async () => {
  const { session, socket } = await joined();
  const events: string[] = [];
  session.on("walk", ({ id, on, walk }) =>
    events.push(`walk:${id}:${on}:${walk}`),
  );
  session.on("tally", ({ id, walk, voters, slay, cute }) =>
    events.push(`tally:${id}:${walk}:${voters}:${slay ?? "-"}:${cute ?? "-"}`),
  );
  session.on("verdict", ({ id, walk, slay, cute, voters }) =>
    events.push(`verdict:${id}:${walk}:${slay}:${cute}:${voters}`),
  );
  socket.sent.length = 0;

  assert.equal(session.sendWalk(true), true);
  assert.equal(session.sendVote(other.id, 1, "slay"), true);
  assert.equal(session.sendVote(other.id, 1, "cute"), true);
  assert.equal(session.sendVote("", 1, "slay"), false);
  assert.equal(session.sendWalk(false), true);
  assert.deepEqual(sentBy(socket), [
    { type: "walk", on: true },
    { type: "vote", id: other.id, walk: 1, mark: "slay" },
    { type: "vote", id: other.id, walk: 1, mark: "cute" },
    { type: "walk", on: false },
  ]);

  serve(socket, {
    type: "walk",
    roomId: "catwalk",
    id: other.id,
    on: true,
    walk: 2,
  });
  serve(socket, {
    type: "tally",
    roomId: "catwalk",
    id: other.id,
    walk: 2,
    voters: 1,
  });
  serve(socket, {
    type: "tally",
    roomId: "catwalk",
    id: other.id,
    walk: 2,
    voters: 3,
    slay: 1,
    cute: 1,
  });
  serve(socket, {
    type: "verdict",
    roomId: "catwalk",
    id: other.id,
    walk: 2,
    slay: 2,
    cute: 1,
    voters: 3,
  });
  assert.deepEqual(events, [
    `walk:${other.id}:true:2`,
    `tally:${other.id}:2:1:-:-`,
    `tally:${other.id}:2:3:1:1`,
    `verdict:${other.id}:2:2:1:3`,
  ]);
});

test("leaving closes the socket and forgets everyone", async () => {
  const { session, socket } = await joined();
  serve(socket, snapshot([entity(0)]));
  session.leaveRoom();
  assert.equal(socket.closedWith, 1000);
  assert.equal(session.remotePlayers.size, 0);
  assert.equal(session.status(), "ready");
  assert.equal(session.room(), null);
});

const account = { id: "u_acct", name: "Kai", isGuest: false, isAdmin: false };

test("adoptIdentity rejoins the same room copy as the signed-in account, in place", async () => {
  const routes: Routes = {};
  const { session, socket } = await joined(routes);
  session.setLook(otherLook);
  session.sendMove(3, 4, 1, "idle");
  routes["GET /api/me"] = () => json(account);

  const adopting = session.adoptIdentity();
  await flush();
  assert.equal(socket.closedWith, 1000);
  const next = FakeSocket.latest();
  assert.notEqual(next, socket);
  const url = new URL(next.url);
  assert.equal(url.pathname, "/ws/room/plaza/1");
  assert.deepEqual(JSON.parse(url.searchParams.get("look") ?? ""), otherLook);
  next.open();
  serve(next, snapshot());
  assert.deepEqual(await adopting, {
    identity: account,
    join: { ok: true, copy: 1 },
  });
  assert.deepEqual(session.identity(), account);
  const [join] = sentBy(next);
  assert.ok(join.type === "join");
  assert.equal(join.entity.id, account.id);
  assert.equal(join.name, account.name);
  assert.deepEqual([join.entity.x, join.entity.z, join.entity.yaw], [3, 4, 1]);
});

/** Enters `owner`'s apartment, then adopts the signed-in account; returns the rejoin socket's path. */
async function adoptAtHome(owner: string): Promise<string> {
  const routes: Routes = {};
  const { session } = setup(routes);
  await session.start();
  const enter = session.enterHome(owner, DEFAULT_LOOK);
  await flush();
  FakeSocket.latest().open();
  serve(FakeSocket.latest(), snapshot());
  await enter;
  routes["GET /api/me"] = () => json(account);
  const adopting = session.adoptIdentity();
  await flush();
  const next = FakeSocket.latest();
  next.open();
  serve(next, snapshot());
  assert.ok((await adopting).join?.ok);
  return new URL(next.url).pathname;
}

test("adoptIdentity at your own home goes to the account's own home", async () => {
  assert.equal(await adoptAtHome(me.id), `/ws/home/${account.id}`);
});

test("adoptIdentity at a friend's home stays at that home", async () => {
  assert.equal(await adoptAtHome("u_friend"), "/ws/home/u_friend");
});

test("adoptIdentity outside a room only refreshes who we are", async () => {
  const routes: Routes = {};
  const { session } = setup(routes);
  await session.start();
  routes["GET /api/me"] = () => json(account);
  assert.deepEqual(await session.adoptIdentity(), {
    identity: account,
    join: null,
  });
  assert.equal(FakeSocket.instances.length, 0);
  assert.equal(session.status(), "ready");
});

test("after logout adoptIdentity carries on as a fresh guest", async () => {
  const routes: Routes = {};
  const { session } = await joined(routes);
  const guest = { ...me, id: "g_fresh", name: "JuicySlice4321" };
  routes["GET /api/me"] = () => json({ error: "no-session" }, 401);
  routes["POST /api/guest"] = () => json(guest, 201);
  const adopting = session.adoptIdentity();
  await flush();
  FakeSocket.latest().open();
  serve(FakeSocket.latest(), snapshot());
  const result = await adopting;
  assert.deepEqual(result.identity, guest);
  assert.ok(result.join?.ok);
});

test("adoptIdentity goes offline when the server has gone away", async () => {
  const routes: Routes = {};
  const { session, socket } = await joined(routes);
  const down = () => {
    throw new TypeError("fetch failed");
  };
  routes["GET /api/me"] = down;
  routes["POST /api/guest"] = down;
  assert.deepEqual(await session.adoptIdentity(), {
    identity: null,
    join: null,
  });
  assert.equal(socket.closedWith, 1000);
  assert.equal(session.status(), "offline");
  assert.equal(session.room(), null);
});

test("report and block name the room copy, and a block drops the player", async () => {
  const bodies: Record<string, unknown> = {};
  const capture = (key: string) => async () => {
    bodies[key] = true;
    return json({ ok: true }, 202);
  };
  const { session, socket } = await joined({
    "POST /api/report": capture("report"),
    "POST /api/block": capture("block"),
  });
  serve(socket, snapshot([entity(1)]));
  serve(socket, {
    type: "profile",
    roomId: "plaza",
    ...other,
    look: otherLook,
  });
  assert.ok(session.remotePlayers.has(other.id));
  const left: string[] = [];
  session.on("leave", (id) => left.push(id));
  assert.equal(await session.report(other.id, "harassment"), true);
  assert.equal(await session.block(other.id), true);
  assert.deepEqual(bodies, { report: true, block: true });
  assert.equal(session.remotePlayers.has(other.id), false);
  assert.deepEqual(left, [other.id]);
});

test("reporting with no room joined does nothing", async () => {
  const { session } = setup();
  assert.equal(await session.report("g_x", "spam"), false);
});

test("signIn logs in and becomes the account; a wrong password changes nothing", async () => {
  const routes: Routes = {};
  const { session } = setup(routes);
  await session.start();
  routes["POST /api/login"] = () => json({ error: "wrong-credentials" }, 401);
  const wrong = await session.signIn("login", "Kai", "not-it-at-all");
  assert.deepEqual(wrong, {
    ok: false,
    status: 401,
    error: "wrong-credentials",
  });
  assert.equal(session.identity()?.isGuest, true);
  routes["POST /api/login"] = () => json(account);
  routes["GET /api/me"] = () => json(account);
  const right = await session.signIn("login", "Kai", "right-password");
  assert.equal(right.ok, true);
  assert.deepEqual(session.identity(), account);
});

test("signOut logs out and carries on as a guest", async () => {
  const routes: Routes = {};
  const { session } = setup(routes);
  routes["GET /api/me"] = () => json(account);
  await session.start();
  const guest = { ...me, id: "g_after", name: "JuicySlice4321" };
  routes["POST /api/logout"] = () => json({ ok: true });
  routes["GET /api/me"] = () => json({ error: "no-session" }, 401);
  routes["POST /api/guest"] = () => json(guest);
  await session.signOut();
  assert.deepEqual(session.identity(), guest);
});

test("copies lists the room copies of the room you're in; none outside one", async () => {
  const routes: Routes = {};
  const { session } = await joined(routes);
  routes["GET /api/rooms/plaza"] = () =>
    json({
      pick: 1,
      copies: [
        { copy: 1, count: 12, full: false },
        { copy: 2, count: 40, full: true },
      ],
    });
  assert.deepEqual(await session.copies(), {
    roomId: "plaza",
    copy: 1,
    copies: [
      { copy: 1, count: 12, full: false },
      { copy: 2, count: 40, full: true },
    ],
  });
  session.leaveRoom();
  assert.equal(await session.copies(), null);
});

test("pickCopy names the copy a join would try first, null when offline", async () => {
  const { session } = setup({
    "GET /api/rooms/karaoke": () =>
      listing(3, [
        { copy: 1, count: 40, full: true },
        { copy: 3, count: 2, full: false },
      ]),
    "GET /api/rooms/bowling": () => json({ error: "down" }, 503),
  });
  await session.start();
  assert.equal(await session.pickCopy("karaoke"), 3);
  assert.equal(await session.pickCopy("bowling"), null);
});

test("going home joins your own apartment copy and sends its layout", async () => {
  const { session } = setup();
  await session.start();
  const enter = session.enterHome(me.id, DEFAULT_LOOK);
  await flush();
  const socket = FakeSocket.latest();
  assert.match(socket.url, /\/ws\/home\/g_me\?look=/);
  socket.open();
  serve(socket, snapshot());
  assert.deepEqual(await enter, { ok: true, copy: 1 });
  assert.equal(
    session.sendHome({ locked: false, guests: "use", furniture: [] }),
    true,
  );
  assert.ok(
    sentBy(socket).some((m) => m.type === "home" && m.home.locked === false),
  );
});

test("a friend's locked or empty apartment turns you away for good", async () => {
  const { session } = setup();
  await session.start();
  const enter = session.enterHome("u_friend", DEFAULT_LOOK);
  await flush();
  FakeSocket.latest().open();
  FakeSocket.latest().drop(4006);
  assert.deepEqual(await enter, { ok: false, reason: "locked" });
});

test("a visitor hears the owner's layout", async () => {
  const { session } = setup();
  await session.start();
  const homes: unknown[] = [];
  session.on("home", (home) => homes.push(home));
  const enter = session.enterHome("u_friend", DEFAULT_LOOK);
  await flush();
  const socket = FakeSocket.latest();
  socket.open();
  serve(socket, snapshot());
  await enter;
  serve(socket, {
    type: "home",
    roomId: "apartment",
    home: {
      locked: false,
      guests: "use",
      furniture: [{ id: "bed", cell: [1, 1], rotation: 0 }],
    },
  });
  assert.equal(homes.length, 1);
});

test("using a light sends its key, and the room's switched-off lights are heard and remembered", async () => {
  const { session } = setup();
  await session.start();
  const heard: (readonly string[])[] = [];
  session.on("pieces", (off) => heard.push(off));
  const enter = session.enterHome("u_friend", DEFAULT_LOOK);
  await flush();
  const socket = FakeSocket.latest();
  socket.open();
  serve(socket, snapshot());
  await enter;
  assert.deepEqual(session.piecesOff, []);
  assert.equal(session.sendUse("lamp@5,3"), true);
  assert.ok(
    sentBy(socket).some((m) => m.type === "use" && m.key === "lamp@5,3"),
  );
  serve(socket, { type: "pieces", roomId: "apartment", off: ["lamp@5,3"] });
  assert.deepEqual(heard, [["lamp@5,3"]]);
  // a late listener reads the latest without waiting for the next change
  assert.deepEqual(session.piecesOff, ["lamp@5,3"]);
  // leaving the apartment turns everything back on
  session.leaveRoom();
  assert.deepEqual(session.piecesOff, []);
});

test("a block in an apartment names its owner, so it reaches that home", async () => {
  let body: unknown = null;
  const { session } = setup({
    "POST /api/block": async (init) => {
      body = JSON.parse(String(init?.body));
      return json({ ok: true }, 202);
    },
  });
  await session.start();
  const enter = session.enterHome("u_friend", DEFAULT_LOOK);
  await flush();
  const socket = FakeSocket.latest();
  socket.open();
  serve(socket, snapshot());
  await enter;
  assert.equal(await session.block("g_x"), true);
  assert.deepEqual(body, {
    targetId: "g_x",
    roomId: "apartment",
    copy: 1,
    owner: "u_friend",
  });
});

test("a snapshot's server time puts the shared wall clock on the server's", async () => {
  resetServerClock();
  const { session } = setup();
  await session.start();
  const join = session.joinRoom("plaza", DEFAULT_LOOK);
  await flush();
  const socket = FakeSocket.latest();
  socket.open();
  assert.equal(clockSynced(), false);
  // the session's own clock reads 0; the server is a minute ahead of it
  serve(socket, snapshot([], 60_000));
  await join;
  assert.equal(clockSynced(), true);
  assert.ok(Math.abs(wallSeconds() * 1000 - Date.now() - 60_000) < 100);
  resetServerClock();
});

test("a snapshot without a server time leaves the wall clock alone", async () => {
  resetServerClock();
  await joined();
  assert.equal(clockSynced(), false);
});

test("emote, game and occupancy messages become events", async () => {
  const { session, socket } = await joined();
  const seen: string[] = [];
  session.on("emote", ({ id, emote }) => seen.push(`emote:${id}:${emote}`));
  session.on("game", ({ from, data }) => seen.push(`game:${from}:${data}`));
  session.on("occupancy", (n) => seen.push(`occupancy:${n}`));
  serve(socket, {
    type: "emote",
    roomId: "plaza",
    id: other.id,
    emote: "wave",
  });
  serve(socket, { type: "game", roomId: "plaza", from: other.id, data: "m1" });
  serve(socket, { type: "occupancy", roomId: "plaza", count: 7 });
  assert.deepEqual(seen, [
    `emote:${other.id}:wave`,
    `game:${other.id}:m1`,
    "occupancy:7",
  ]);
  socket.sent.length = 0;
  assert.equal(session.sendGame(other.id, "m2"), true);
  assert.deepEqual(sentBy(socket), [
    { type: "game", to: other.id, data: "m2" },
  ]);
});

test("a join fails with 'network' when the room listing is unreachable", async () => {
  const { session } = setup({
    "GET /api/rooms/plaza": () => json({ error: "down" }, 503),
  });
  await session.start();
  assert.deepEqual(await session.joinRoom("plaza", DEFAULT_LOOK), {
    ok: false,
    reason: "network",
  });
});

test("a join that never finds an open copy under the cap reports 'full'", async () => {
  const { session } = setup({
    "GET /api/rooms/plaza": () =>
      listing(1, [{ copy: 1, count: 60, full: true }]),
  });
  await session.start();
  const join = session.joinRoom("plaza", DEFAULT_LOOK);
  // candidates: the pick (1), then one past the highest (2)
  for (const copy of [1, 2]) {
    await flush();
    const socket = FakeSocket.latest();
    assert.match(socket.url, new RegExp(`/plaza/${copy}\\?`));
    socket.open();
    socket.drop(4001);
  }
  assert.deepEqual(await join, { ok: false, reason: "full" });
});

test("switchCopy needs a room, does nothing for the same copy, else rejoins", async () => {
  const { session } = setup();
  await session.start();
  assert.deepEqual(await session.switchCopy(2), {
    ok: false,
    reason: "offline",
  });
  const joinedSession = await joined();
  assert.deepEqual(await joinedSession.session.switchCopy(1), {
    ok: true,
    copy: 1,
  });
  const moving = joinedSession.session.switchCopy(2);
  await flush();
  assert.match(FakeSocket.latest().url, /\/plaza\/2\?/);
  FakeSocket.latest().open();
  serve(FakeSocket.latest(), snapshot());
  assert.deepEqual(await moving, { ok: true, copy: 2 });
});

test("copies is null when the listing fails; sendMove refuses a pose the server would reject", async () => {
  const routes: Routes = {};
  const { session } = await joined(routes);
  routes["GET /api/rooms/plaza"] = () => json({ error: "down" }, 503);
  assert.equal(await session.copies(), null);
  assert.equal(session.sendMove(Number.NaN, 0, 0, "idle"), false);
});

test("a failed report or block returns false and keeps the player", async () => {
  const { session, socket } = await joined({
    "POST /api/report": () => json({ error: "no" }, 500),
    "POST /api/block": () => json({ error: "no" }, 500),
  });
  serve(socket, snapshot([entity(1)]));
  assert.equal(await session.report(other.id, "spam"), false);
  assert.equal(await session.block(other.id), false);
  assert.ok(session.remotePlayers.has(other.id));
  // blocking someone you can't see, with no room, still reports the result
  session.leaveRoom();
  assert.equal(await session.block("g_x"), false);
});

test("admin and friend calls report whether the server accepted them", async () => {
  const ok = () => json({ ok: true });
  const no = () => json({ error: "forbidden" }, 403);
  const accept = setup({
    "GET /api/admin/reports": () => json({ reports: [] }),
    "POST /api/admin/ban": ok,
    "POST /api/friend": ok,
    "POST /api/unfriend": ok,
  });
  await accept.session.start();
  assert.deepEqual(await accept.session.reports(), []);
  assert.equal(await accept.session.ban("g_x", "spam"), true);
  assert.equal(await accept.session.friend("g_x"), true);
  assert.equal(await accept.session.unfriend("g_x"), true);
  const refuse = setup({
    "GET /api/admin/reports": no,
    "POST /api/admin/ban": no,
    "POST /api/friend": no,
    "POST /api/unfriend": no,
  });
  await refuse.session.start();
  assert.equal(await refuse.session.reports(), null);
  assert.equal(await refuse.session.ban("g_x", "spam"), false);
  assert.equal(await refuse.session.friend("g_x"), false);
  assert.equal(await refuse.session.unfriend("g_x"), false);
});

test("club actions use the account API independently of room transport", async () => {
  const { session } = setup({
    "GET /api/clubs": () => json({ clubs: [] }),
    "POST /api/clubs": () => json({ clubs: [] }),
    "GET /api/admin/club-reports": () => json({ reports: [] }),
  });
  assert.deepEqual(await session.clubs(), { ok: true, value: { clubs: [] } });
  assert.deepEqual(
    await session.clubAction({ type: "leave", clubId: "club_a" }),
    { ok: true, value: { clubs: [] } },
  );
  assert.deepEqual(await session.clubReports(), { ok: true, value: [] });
});

test("activity commands and snapshots resync and clear on leaving", async () => {
  const { session, socket, timers } = await joined();
  const seen: unknown[] = [];
  session.on("activity", (state) => seen.push(state));
  assert.ok(session.sendActivity({ action: "open", mode: "museum-relay" }));
  assert.deepEqual(sentBy(socket).at(-1), {
    type: "activity",
    command: { action: "open", mode: "museum-relay" },
  });
  const state = {
    epoch: "room-epoch",
    session: null,
    invite: {
      id: 1,
      round: 1,
      from: other.id,
      mode: "museum-relay",
      expires: 30_000,
    },
  };
  serve(socket, { type: "activity-state", roomId: "plaza", ...state });
  assert.deepEqual(seen, [state]);
  timers.advance(HEARTBEAT_MS);
  assert.ok(
    sentBy(socket).some(
      (m) => m.type === "activity" && m.command.action === "sync",
    ),
  );
  session.leaveRoom();
  assert.deepEqual(seen.at(-1), {
    epoch: state.epoch,
    session: null,
    invite: null,
  });
  assert.equal(session.sendActivity({ action: "sync" }), false);
});
