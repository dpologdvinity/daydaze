// The API client: routes send credentials with the right method, path and body,
// replies are validated, and errors are reported rather than thrown.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_LOOK } from "../../game/avatar/look.ts";
import { createDefaultSave, serializeSave } from "../../game/save.ts";
import { createApi, parseReports, type Fetch } from "./api.ts";

const identity = {
  id: "g_abc",
  name: "MangoGuest1234",
  isGuest: true,
  isAdmin: false,
};

type Call = { url: string; init: RequestInit };

function fakeFetch(respond: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetch: Fetch = async (url, init) => {
    const call = { url, init };
    calls.push(call);
    return respond(call);
  };
  return { fetch, calls };
}
const json = (body: unknown, status = 200) => Response.json(body, { status });

test("every route sends credentials and the right method, path and body", async () => {
  const { fetch, calls } = fakeFetch(({ url }) =>
    url.endsWith("/api/rooms/plaza")
      ? json({ copies: [{ copy: 1, count: 0, full: false }], pick: 1 })
      : url.endsWith("/api/save")
        ? new Response(serializeSave(createDefaultSave("Kai")))
        : url.endsWith("/api/logout") ||
            url.endsWith("/api/block") ||
            url.endsWith("/api/report")
          ? new Response(null, { status: url.endsWith("/report") ? 201 : 204 })
          : json(identity),
  );
  const api = createApi({ fetch, baseUrl: "http://game" });
  await api.guest();
  await api.signup("Kai", "hunter22");
  await api.login("Kai", "hunter22");
  await api.logout();
  await api.me();
  await api.getSave("Kai");
  await api.putSave(createDefaultSave("Kai"));
  await api.rooms("plaza");
  await api.report({
    targetId: "u_x",
    reason: "spam",
    roomId: "plaza",
    copy: 1,
  });
  await api.block("u_x", { roomId: "plaza", copy: 2 });
  await api.ban("g_troll", "slurs in chat");
  assert.deepEqual(
    calls.map(({ url, init }) => `${init.method} ${url}`),
    [
      "POST http://game/api/guest",
      "POST http://game/api/signup",
      "POST http://game/api/login",
      "POST http://game/api/logout",
      "GET http://game/api/me",
      "GET http://game/api/save",
      "PUT http://game/api/save",
      "GET http://game/api/rooms/plaza",
      "POST http://game/api/report",
      "POST http://game/api/block",
      "POST http://game/api/admin/ban",
    ],
  );
  assert.ok(calls.every(({ init }) => init.credentials === "include"));
  assert.deepEqual(JSON.parse(String(calls[1].init.body)), {
    username: "Kai",
    password: "hunter22",
  });
  assert.deepEqual(JSON.parse(String(calls[9].init.body)), {
    targetId: "u_x",
    roomId: "plaza",
    copy: 2,
  });
  assert.deepEqual(JSON.parse(String(calls[10].init.body)), {
    targetId: "g_troll",
    reason: "slurs in chat",
  });
  assert.equal(calls[4].init.body, undefined);
});

test("identities, saves and room lists are validated before use", async () => {
  const bad = createApi({
    fetch: fakeFetch(() => json({ ...identity, isAdmin: "yes" })).fetch,
  });
  assert.deepEqual(await bad.me(), {
    ok: false,
    status: 200,
    error: "invalid-response",
  });
  const rooms = createApi({
    fetch: fakeFetch(() =>
      json({ copies: [{ copy: 0, count: 1, full: false }], pick: 1 }),
    ).fetch,
  });
  assert.equal((await rooms.rooms("plaza")).ok, false);
  const venues = (v: unknown) =>
    createApi({
      fetch: fakeFetch(() =>
        json({
          copies: [{ copy: 1, count: 4, full: false, venues: v }],
          pick: 1,
        }),
      ).fetch,
    }).rooms("city");
  const withVenues = await venues({ karaoke: 2 });
  assert.ok(withVenues.ok);
  assert.deepEqual(withVenues.value.copies[0]?.venues, { karaoke: 2 });
  assert.equal((await venues({ moon: 2 })).ok, false);
  assert.equal((await venues({ karaoke: 0 })).ok, false);
  assert.equal((await venues([1])).ok, false);
  const save = createApi({
    fetch: fakeFetch(() => json({ version: 1, name: "Kai", look: "junk" }))
      .fetch,
  });
  const loaded = await save.getSave("Kai");
  assert.ok(loaded.ok);
  assert.deepEqual(loaded.value.look, DEFAULT_LOOK);
});

test("server errors and network failures are reported, never thrown", async () => {
  const refused = createApi({
    fetch: async () => {
      throw new TypeError("fetch failed");
    },
  });
  assert.deepEqual(await refused.me(), {
    ok: false,
    status: 0,
    error: "network",
  });
  const unauthorized = createApi({
    fetch: fakeFetch(() => json({ error: "no-session" }, 401)).fetch,
  });
  assert.deepEqual(await unauthorized.me(), {
    ok: false,
    status: 401,
    error: "no-session",
  });
  const html = createApi({
    fetch: fakeFetch(
      () => new Response("<h1>Bad gateway</h1>", { status: 502 }),
    ).fetch,
  });
  assert.deepEqual(await html.guest(), {
    ok: false,
    status: 502,
    error: "http-502",
  });
});

test("admin reports are validated row by row; bad rows are dropped", () => {
  const good = {
    id: 7,
    reporter_id: "u_a",
    target_id: "g_b",
    reason: "harassment",
    room_id: "plaza",
    copy: 2,
    chat: JSON.stringify([
      { id: "g_b", name: "Troll", text: "you suck", at: 5 },
    ]),
    created_at: 1000,
  };
  assert.deepEqual(
    parseReports(JSON.stringify({ reports: [good, { ...good, id: "x" }] })),
    [
      {
        id: 7,
        reporterId: "u_a",
        targetId: "g_b",
        reason: "harassment",
        roomId: "plaza",
        copy: 2,
        chat: [{ name: "Troll", text: "you suck" }],
        at: 1000,
      },
    ],
  );
  assert.equal(parseReports("nope"), null);
});

test("progress routes use the right method, path and body, and validate replies", async () => {
  const progress = {
    xp: { street: 1, fame: 2, hustle: 3 },
    title: null,
    dailyXpLeft: 5000,
  };
  const board = {
    week: 1,
    startsAt: 0,
    endsAt: 1,
    entries: [],
    you: null,
  };
  const { fetch, calls } = fakeFetch(({ url }) =>
    json(url.includes("/leaderboard/") ? board : progress),
  );
  const api = createApi({ fetch });
  assert.deepEqual(await api.progress(), { ok: true, value: progress });
  const visit = await api.visit("plaza");
  assert.equal(visit.ok, false, "a visit reply without its ladder is refused");
  assert.equal((await api.joinEventNight("pulse")).ok, false);
  assert.equal((await api.finishShift("boba", 8, 12)).ok, false);
  assert.equal(
    (await api.finishShift("patrol", 6, 4, "s_0123456789abcdef")).ok,
    false,
  );
  assert.equal((await api.lift("boots", "mall")).ok, false);
  assert.equal((await api.startCourier(0, 1)).ok, false);
  assert.equal(
    (await api.settleCourier("c_0123456789abcdef", "delivered", 80)).ok,
    false,
  );
  assert.equal((await api.setTitle(null)).ok, true);
  assert.equal((await api.scoreBoard("bowling")).ok, true);
  assert.equal((await api.ladderBoard("fame")).ok, true);
  assert.deepEqual(
    calls.map(({ url, init }) => [init.method, url, init.body]),
    [
      ["GET", "/api/progress", undefined],
      ["POST", "/api/progress/visit", '{"roomId":"plaza"}'],
      ["POST", "/api/progress/event-night", '{"roomId":"pulse"}'],
      ["POST", "/api/progress/shift", '{"job":"boba","right":8,"tips":12}'],
      [
        "POST",
        "/api/progress/shift",
        '{"job":"patrol","right":6,"tips":4,"settlementId":"s_0123456789abcdef"}',
      ],
      ["POST", "/api/progress/lift", '{"item":"boots","store":"mall"}'],
      ["POST", "/api/progress/courier/start", '{"pickup":0,"drop":1}'],
      [
        "POST",
        "/api/progress/courier/settle",
        '{"claimId":"c_0123456789abcdef","outcome":"delivered","health":80}',
      ],
      ["POST", "/api/progress/title", '{"title":null}'],
      ["GET", "/api/leaderboard/score/bowling", undefined],
      ["GET", "/api/leaderboard/ladder/fame", undefined],
    ],
  );
  const score = await api.submitScore("bowling", 150);
  assert.equal(score.ok, false, "a score reply without its grade is refused");
  assert.equal(calls.at(-1)?.init.body, '{"game":"bowling","score":150}');
});

test("journal retries request the journal-only save mode and keep progress revision header", async () => {
  const save = createDefaultSave("Kai");
  const { fetch, calls } = fakeFetch(
    () =>
      new Response(serializeSave(save), {
        headers: { "X-Daydaze-Progress-Rev": "12" },
      }),
  );
  const api = createApi({ fetch, baseUrl: "http://game" });
  const res = await api.putSave(save, true);
  assert.ok(res.ok);
  assert.equal(res.progressRev, 12);
  assert.equal(calls[0]?.url, "http://game/api/save?hobbies=1");
  assert.equal(calls[0]?.init.method, "PUT");
});

test("friend routes post the target, and the friends list is validated", async () => {
  const { fetch, calls } = fakeFetch(({ url }) =>
    url.endsWith("/api/friends")
      ? json({ friends: [], incoming: [], sent: [] })
      : url.endsWith("/api/progress/city-event")
        ? json({ nope: true })
        : new Response(null, { status: 204 }),
  );
  const api = createApi({ fetch });
  assert.equal((await api.friend("u_a")).ok, true);
  assert.equal((await api.unfriend("u_a")).ok, true);
  assert.deepEqual(await api.friends(), {
    ok: true,
    value: { friends: [], incoming: [], sent: [] },
  });
  assert.equal((await api.joinCityEvent("flashmob", 3)).ok, false, "no ladder");
  assert.deepEqual(
    calls.map(({ url, init }) => [init.method, url, init.body]),
    [
      ["POST", "/api/friend", '{"targetId":"u_a"}'],
      ["POST", "/api/unfriend", '{"targetId":"u_a"}'],
      ["GET", "/api/friends", undefined],
      ["POST", "/api/progress/city-event", '{"kind":"flashmob","slot":3}'],
    ],
  );
  const bad = createApi({ fetch: fakeFetch(() => json({ friends: 7 })).fetch });
  assert.equal((await bad.friends()).ok, false);
});

test("putSave sets keepalive only when asked and the body fits", async () => {
  const { fetch, calls } = fakeFetch(
    () => new Response(serializeSave(createDefaultSave("Kai"))),
  );
  const api = createApi({ fetch, baseUrl: "http://game" });
  await api.putSave(createDefaultSave("Kai"));
  await api.putSave(createDefaultSave("Kai"), false, true);
  const big = { ...createDefaultSave("Kai"), name: "K".repeat(70_000) };
  await api.putSave(big, false, true);
  assert.deepEqual(
    calls.map(({ init }) => init.keepalive),
    [undefined, true, undefined],
  );
});

test("hotspots responses are validated and bounded", async () => {
  const valid = createApi({
    fetch: fakeFetch(() =>
      json({
        updatedAt: 1_700_000_000_000,
        total: 7,
        venues: [
          { roomId: "city", hostRoom: "city", count: 5, copy: 1, full: false },
          {
            roomId: "ramen-shop",
            hostRoom: "city",
            count: 2,
            copy: 1,
            full: false,
          },
        ],
      }),
    ).fetch,
  });
  const ok = await valid.hotspots();
  assert.ok(ok.ok);
  assert.deepEqual(ok.value, {
    updatedAt: 1_700_000_000_000,
    total: 7,
    venues: [
      { roomId: "city", hostRoom: "city", count: 5, copy: 1, full: false },
      {
        roomId: "ramen-shop",
        hostRoom: "city",
        count: 2,
        copy: 1,
        full: false,
      },
    ],
  });

  // Malformed payloads are rejected.
  const badCases = [
    {},
    { updatedAt: "now", total: 1, venues: [] },
    { updatedAt: 100, total: -1, venues: [] },
    {
      updatedAt: 100,
      total: 1,
      venues: [
        { roomId: "moon", hostRoom: "city", count: 1, copy: 1, full: false },
      ],
    },
    {
      updatedAt: 100,
      total: 1,
      venues: [
        { roomId: "plaza", hostRoom: "plaza", count: 0, copy: 1, full: false },
      ],
    },
    {
      updatedAt: 100,
      total: 1,
      venues: [
        { roomId: "plaza", hostRoom: "plaza", count: 2, copy: 0, full: false },
      ],
    },
    {
      updatedAt: 100,
      total: 1,
      venues: [
        { roomId: "plaza", hostRoom: "plaza", count: 2, copy: 1, full: "no" },
      ],
    },
    {
      updatedAt: 100,
      total: 1,
      venues: Array.from({ length: 13 }, (_, i) => ({
        roomId: "plaza",
        hostRoom: "plaza",
        count: i + 1,
        copy: 1,
        full: false,
      })),
    },
  ];
  for (const payload of badCases) {
    const api = createApi({ fetch: fakeFetch(() => json(payload)).fetch });
    const res = await api.hotspots();
    assert.deepEqual(res, {
      ok: false,
      status: 200,
      error: "invalid-response",
    });
  }
});

test("hotspot parser rejects private, impossible, duplicate and inconsistent destinations", async () => {
  const good = {
    roomId: "karaoke",
    hostRoom: "city",
    count: 2,
    copy: 1,
    full: false,
  };
  for (const venues of [
    [{ ...good, roomId: "apartment", hostRoom: "apartment" }],
    [{ ...good, roomId: "jail", hostRoom: "jail" }],
    [{ ...good, hostRoom: "apartment" }],
    [{ ...good, hostRoom: "plaza" }],
    [{ ...good, roomId: "plaza" }],
    [{ ...good, count: 3 }],
    [{ ...good, count: 1.5 }],
    [good, good],
  ]) {
    const api = createApi({
      fetch: fakeFetch(() => json({ updatedAt: 100, total: 2, venues })).fetch,
    });
    assert.deepEqual(await api.hotspots(), {
      ok: false,
      status: 200,
      error: "invalid-response",
    });
  }
});
