// Tests for server/src/routes.ts: HTTP method and path routing for the Worker API.
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchRoute, needsOriginCheck } from "./routes.ts";

test("fixed API routes match by method and path", () => {
  assert.deepEqual(matchRoute("POST", "/api/guest"), { kind: "guest" });
  assert.deepEqual(matchRoute("POST", "/api/signup"), { kind: "signup" });
  assert.deepEqual(matchRoute("POST", "/api/login"), { kind: "login" });
  assert.deepEqual(matchRoute("POST", "/api/logout"), { kind: "logout" });
  assert.deepEqual(matchRoute("GET", "/api/me"), { kind: "me" });
  assert.deepEqual(matchRoute("GET", "/api/save"), { kind: "save-get" });
  assert.deepEqual(matchRoute("PUT", "/api/save"), { kind: "save-put" });
  assert.deepEqual(matchRoute("POST", "/api/report"), { kind: "report" });
  assert.deepEqual(matchRoute("POST", "/api/block"), { kind: "block" });
  assert.deepEqual(matchRoute("POST", "/api/friend"), { kind: "friend" });
  assert.deepEqual(matchRoute("POST", "/api/unfriend"), { kind: "unfriend" });
  assert.deepEqual(matchRoute("GET", "/api/friends"), { kind: "friends" });
  assert.deepEqual(matchRoute("POST", "/api/admin/ban"), { kind: "admin-ban" });
  assert.deepEqual(matchRoute("GET", "/api/admin/reports"), {
    kind: "admin-reports",
  });
});

test("club directory and mutations are account routes with protected writes", () => {
  const get = matchRoute("GET", "/api/clubs");
  const post = matchRoute("POST", "/api/clubs");
  assert.deepEqual(get, { kind: "clubs" });
  assert.deepEqual(post, { kind: "club-action" });
  assert.deepEqual(matchRoute("GET", "/api/admin/club-reports"), {
    kind: "admin-club-reports",
  });
  assert.ok(get && post);
  assert.equal(needsOriginCheck("GET", get), false);
  assert.equal(needsOriginCheck("POST", post), true);
  assert.equal(matchRoute("DELETE", "/api/clubs"), null);
});

test("room routes accept only known rooms and copies 1 to 99", () => {
  assert.deepEqual(matchRoute("GET", "/api/rooms/plaza"), {
    kind: "rooms",
    roomId: "plaza",
  });
  assert.deepEqual(matchRoute("GET", "/ws/room/velvet-room/2"), {
    kind: "ws",
    roomId: "velvet-room",
    copy: 2,
  });
  assert.deepEqual(matchRoute("GET", "/ws/room/plaza/99"), {
    kind: "ws",
    roomId: "plaza",
    copy: 99,
  });
  for (const path of [
    "/api/rooms/nowhere",
    "/api/rooms/toString",
    "/ws/room/plaza/0",
    "/ws/room/plaza/100",
    "/ws/room/plaza/01",
    "/ws/room/plaza/1.5",
    "/ws/room/nowhere/1",
    "/ws/room/plaza",
  ])
    assert.equal(matchRoute("GET", path), null, path);
});

test("wrong methods and unknown paths do not match", () => {
  for (const [method, path] of [
    ["GET", "/api/guest"],
    ["DELETE", "/api/save"],
    ["POST", "/api/me"],
    ["POST", "/api/rooms/plaza"],
    ["GET", "/api/admin/ban"],
    ["GET", "/api/guest/"],
    ["GET", "/"],
  ])
    assert.equal(matchRoute(method, path), null, `${method} ${path}`);
});

test("a home socket names its owner; a bad owner id matches nothing", () => {
  assert.deepEqual(matchRoute("GET", "/ws/home/u_abc123"), {
    kind: "home",
    ownerId: "u_abc123",
  });
  assert.equal(matchRoute("POST", "/ws/home/u_abc123"), null);
  assert.equal(matchRoute("GET", "/ws/home/"), null);
  assert.equal(matchRoute("GET", `/ws/home/${"x".repeat(40)}`), null);
  assert.equal(matchRoute("GET", "/ws/home/a%20b"), null);
});

test("every WebSocket route and every non-GET request needs an Origin check", () => {
  const ws = matchRoute("GET", "/ws/room/plaza/1");
  const home = matchRoute("GET", "/ws/home/u_abc123");
  const me = matchRoute("GET", "/api/me");
  const guest = matchRoute("POST", "/api/guest");
  assert.ok(ws && home && me && guest);
  // Cross-site WebSocket hijacking: both socket kinds must be checked.
  assert.equal(needsOriginCheck("GET", ws), true);
  assert.equal(needsOriginCheck("GET", home), true);
  assert.equal(needsOriginCheck("POST", guest), true);
  // Plain reads are same-origin-policy protected, so they skip it.
  assert.equal(needsOriginCheck("GET", me), false);
});

test("progress and leaderboard routes match by method and path", () => {
  assert.deepEqual(matchRoute("GET", "/api/progress"), { kind: "progress" });
  assert.deepEqual(matchRoute("POST", "/api/progress/score"), {
    kind: "progress-score",
  });
  assert.deepEqual(matchRoute("POST", "/api/progress/visit"), {
    kind: "progress-visit",
  });
  assert.deepEqual(matchRoute("POST", "/api/progress/city-event"), {
    kind: "progress-city-event",
  });
  assert.deepEqual(matchRoute("POST", "/api/progress/event-night"), {
    kind: "progress-event-night",
  });
  assert.deepEqual(matchRoute("POST", "/api/progress/shift"), {
    kind: "progress-shift",
  });
  assert.deepEqual(matchRoute("POST", "/api/progress/lift"), {
    kind: "progress-lift",
  });
  assert.deepEqual(matchRoute("POST", "/api/progress/courier/start"), {
    kind: "progress-courier-start",
  });
  assert.deepEqual(matchRoute("POST", "/api/progress/courier/settle"), {
    kind: "progress-courier-settle",
  });
  assert.deepEqual(matchRoute("POST", "/api/progress/title"), {
    kind: "progress-title",
  });
  assert.deepEqual(matchRoute("GET", "/api/leaderboard/score/bowling"), {
    kind: "board-score",
    game: "bowling",
  });
  assert.deepEqual(matchRoute("GET", "/api/leaderboard/ladder/fame"), {
    kind: "board-ladder",
    ladder: "fame",
  });
});

test("leaderboards name only real games and ladders, and only read", () => {
  for (const [method, path] of [
    ["GET", "/api/leaderboard/score/nope"],
    ["GET", "/api/leaderboard/score/toString"],
    ["GET", "/api/leaderboard/ladder/nope"],
    ["GET", "/api/leaderboard/ladder/toString"],
    ["POST", "/api/leaderboard/score/bowling"],
    ["GET", "/api/progress/score"],
    ["GET", "/api/progress/courier/start"],
    ["GET", "/api/progress/courier/settle"],
    ["PUT", "/api/progress"],
  ])
    assert.equal(matchRoute(method, path), null, `${method} ${path}`);
});

test("progress writes need the Origin check", () => {
  const score = matchRoute("POST", "/api/progress/score");
  assert.ok(score);
  assert.equal(needsOriginCheck("POST", score), true);
});
