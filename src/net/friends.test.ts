// Friends: asking each other makes friends, one way is a request, and a friends
// reply with anything off is refused.
import assert from "node:assert/strict";
import { test } from "node:test";
import { friendLists, friendTrip, parseFriends } from "./friends.ts";

const names = new Map([
  ["u_a", "Ana"],
  ["u_b", "Bea"],
  ["u_c", "Cass"],
  ["u_d", "Dee"],
]);

test("asking each other makes friends; one way is a request", () => {
  const lists = friendLists(
    ["u_b", "u_c", "g_gone"],
    ["u_b", "u_d"],
    names,
    new Map([["u_b", { roomId: "plaza", copy: 2 }]]),
  );
  assert.deepEqual(lists, {
    friends: [{ id: "u_b", name: "Bea", room: { roomId: "plaza", copy: 2 } }],
    incoming: [{ id: "u_d", name: "Dee" }],
    // a guest whose session ended has no name and drops out
    sent: [{ id: "u_c", name: "Cass" }],
  });
  assert.deepEqual(parseFriends(JSON.parse(JSON.stringify(lists))), lists);
});

test("a friends reply with anything off is refused", () => {
  const ok = { friends: [], incoming: [], sent: [] };
  assert.deepEqual(parseFriends(ok), ok);
  assert.equal(parseFriends({ ...ok, sent: [{ id: "u_a" }] }), null);
  assert.equal(
    parseFriends({
      ...ok,
      friends: [{ id: "u_a", name: "Ana", room: { roomId: "moon", copy: 1 } }],
    }),
    null,
  );
  assert.equal(
    parseFriends({ ...ok, friends: [{ id: "u_a", name: "Ana" }] }),
    null,
  );
  assert.equal(parseFriends(null), null);
});

test("parseFriends takes a room copy object and rejects a bare room id", () => {
  const friend = { id: "u_" + "b".repeat(20), name: "Vela" };
  const lists = (room: unknown) => ({
    incoming: [],
    sent: [],
    friends: [{ ...friend, room }],
  });
  assert.ok(parseFriends(lists({ roomId: "pulse", copy: 1 })));
  assert.equal(parseFriends(lists("pulse")), null);
});

test("a friend's venue inside the city comes through, and a bad venue is refused", () => {
  const friend = { id: "u_" + "b".repeat(20), name: "Vela" };
  const lists = (room: unknown) => ({
    incoming: [],
    sent: [],
    friends: [{ ...friend, room }],
  });
  const at = { roomId: "city", copy: 3, venue: "karaoke" };
  assert.deepEqual(parseFriends(lists(at))?.friends[0]?.room, at);
  assert.equal(parseFriends(lists({ ...at, venue: "moon" })), null);
  assert.equal(parseFriends(lists({ ...at, venue: 4 })), null);
});

test("a friend in a walk-in is reached inside its doorway, in the city or from another room", () => {
  const at = { roomId: "city", copy: 2, venue: "velvet-room" } as const;
  // from another room: join their copy and land inside the club
  const away = friendTrip("plaza", at, "velvet-room");
  assert.equal(away.switchCopy, false);
  assert.equal(away.travel?.room, "city");
  assert.ok(away.travel?.spawn);
  // already in the city: switch copy, then walk in too
  const here = friendTrip("city", at, "velvet-room");
  assert.equal(here.switchCopy, true);
  assert.deepEqual(here.travel, away.travel);
});

test("a friend on the street, or in a room of their own, needs no doorway spot", () => {
  // same room, nothing but the copy changes
  assert.deepEqual(friendTrip("city", { roomId: "city", copy: 2 }, "city"), {
    switchCopy: true,
    travel: undefined,
  });
  // a standalone room that shares a walk-in's id gets no city spawn
  assert.deepEqual(
    friendTrip("plaza", { roomId: "karaoke", copy: 1 }, "karaoke"),
    { switchCopy: false, travel: { room: "karaoke", spawn: undefined } },
  );
});
