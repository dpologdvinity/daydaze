// Tests for server/src/roomCore.ts: room copy state, messaging, visibility and moderation.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  decodeServerMessage,
  encodeClientMessage,
  type EntityDelta,
  type ServerMessage,
} from "../../src/net/networkProtocol.ts";
import { DEFAULT_LOOK } from "../../src/game/avatar/look.ts";
import {
  WALK_INS,
  cityPoint,
  pointOutFrom,
  walkInVenueAt,
} from "../../src/game/city/buildings/walkIns.ts";
import {
  CITY_RECONNECT_GRACE_MS,
  CITY_STEP_SLACK,
  INTEREST_RADIUS,
  MAX_CITY_SPEED,
  MAX_CITY_STEP,
  MAX_INVALID_MESSAGES,
  RoomCore,
  type CloseReason,
  type RoomPlayer,
} from "./roomCore.ts";

const look = DEFAULT_LOOK;
const otherLook = { ...DEFAULT_LOOK, hairStyle: "ponytail" };

function setup(capacity?: number, roomId = "plaza") {
  const clock = { t: 0 };
  const room = new RoomCore({
    roomId,
    ...(capacity !== undefined && { capacity }),
    now: () => clock.t,
  });
  function join(id: string, overrides: Partial<RoomPlayer> = {}) {
    const received: ServerMessage[] = [];
    const closed: CloseReason[] = [];
    const result = room.join(
      {
        id,
        name: `Name-${id}`,
        isGuest: false,
        isAdmin: false,
        look,
        ...overrides,
      },
      (raw) => {
        const message = decodeServerMessage(raw);
        assert.ok(message, `server sent an invalid frame: ${raw}`);
        received.push(message);
      },
      (reason) => closed.push(reason),
    );
    return { id, result, received, closed };
  }
  return { room, clock, join };
}

function entity(id: string, overrides: Partial<EntityDelta> = {}): EntityDelta {
  return { id, x: 1, z: 1, yaw: 0, action: "idle", timestamp: 0, ...overrides };
}
const update = (ent: EntityDelta) =>
  encodeClientMessage({ type: "update", entity: ent });
const chat = (text: string) => encodeClientMessage({ type: "chat", text });
const emote = (name: string) =>
  encodeClientMessage({ type: "emote", emote: name });
const ofType = <T extends ServerMessage["type"]>(
  messages: ServerMessage[],
  type: T,
) =>
  messages.filter(
    (m): m is Extract<ServerMessage, { type: T }> => m.type === type,
  );

test("joining sends a snapshot and every occupant's profile, and announces the newcomer", () => {
  const { room, clock, join } = setup();
  const a = join("a");
  room.handle("a", update(entity("a", { x: 2, z: 3 })));
  clock.t = 1_763_500_000_123;
  const b = join("b");

  assert.deepEqual(b.result, { ok: true });
  assert.deepEqual(b.received.slice(0, 2), [
    {
      type: "snapshot",
      roomId: "plaza",
      entities: [entity("a", { x: 2, z: 3 })],
      time: 1_763_500_000_123,
    },
    {
      type: "profile",
      roomId: "plaza",
      id: "a",
      name: "Name-a",
      look,
    },
  ]);
  assert.deepEqual(ofType(a.received, "profile"), [
    {
      type: "profile",
      roomId: "plaza",
      id: "b",
      name: "Name-b",
      look,
    },
  ]);
  assert.deepEqual(ofType(a.received, "occupancy").at(-1), {
    type: "occupancy",
    roomId: "plaza",
    count: 2,
  });
  assert.equal(room.occupancy(), 2);
  assert.equal(room.ids().length, 2);
});

test("joins are rejected when invalid, duplicated, full or banned", () => {
  const { room, join } = setup(2);
  assert.deepEqual(join(" ").result, { ok: false, reason: "invalid" });
  assert.deepEqual(join("x", { name: "" }).result, {
    ok: false,
    reason: "invalid",
  });
  for (const overrides of [
    { name: "x" },
    { name: "Bad\u00e9name" },
    { look: { hair: 1 } },
    { look: { ...DEFAULT_LOOK, skin: "not-a-color" } },
  ])
    assert.deepEqual(join("x", overrides).result, {
      ok: false,
      reason: "invalid",
    });
  join("admin", { isAdmin: true });
  join("b");
  assert.deepEqual(join("b").result, { ok: false, reason: "invalid" });
  const c = join("c");
  assert.deepEqual(c.result, { ok: false, reason: "full" });
  assert.deepEqual(c.received, []);
  assert.equal(room.ban("admin", "b"), true);
  assert.deepEqual(join("b").result, { ok: false, reason: "banned" });
  assert.equal(room.occupancy(), 1);
});

test("updates broadcast a delta under the session id, clamped to the walkable floor", () => {
  const { room, join } = setup();
  const a = join("a");
  const b = join("b");
  a.received.length = 0;
  b.received.length = 0;

  room.handle("b", update(entity("spoofed", { x: 15, z: 4, timestamp: 5 })));

  assert.deepEqual(ofType(a.received, "delta"), [
    {
      type: "delta",
      roomId: "plaza",
      entity: entity("b", { x: 12, z: 4, timestamp: 5 }),
    },
  ]);
  assert.deepEqual(b.received, []);

  room.handle("b", update(entity("b", { x: 3, timestamp: 4 })));
  assert.equal(ofType(a.received, "delta").length, 1, "stale timestamp");
});

test("a join message updates the look, ignores the client's name and moves the avatar", () => {
  const { room, join } = setup();
  const a = join("a");
  join("b");
  a.received.length = 0;

  room.handle(
    "b",
    encodeClientMessage({
      type: "join",
      roomId: "anything",
      name: "Impostor",
      look: otherLook,
      entity: entity("b", { x: 4 }),
    }),
  );

  assert.deepEqual(ofType(a.received, "profile"), [
    {
      type: "profile",
      roomId: "plaza",
      id: "b",
      name: "Name-b",
      look: otherLook,
    },
  ]);
  assert.equal(ofType(a.received, "delta")[0]?.entity.x, 4);
});

test("movement is limited to about 15 updates per second", () => {
  const { room, clock, join } = setup();
  const a = join("a");
  join("b");
  a.received.length = 0;
  for (let i = 1; i <= 100; i++)
    room.handle("b", update(entity("b", { timestamp: i })));
  const burst = ofType(a.received, "delta").length;
  assert.ok(burst >= 5 && burst <= 15, `${burst}`);

  for (let i = 1; i <= 30; i++) {
    clock.t = 10_000 + (i * 1000) / 15;
    room.handle("b", update(entity("b", { timestamp: 100 + i })));
  }
  assert.equal(ofType(a.received, "delta").length - burst, 30, "steady 15 Hz");
});

test("a reconnect keeps the player's chat budget instead of refilling it", () => {
  const { room, clock, join } = setup();
  const a = join("a");
  join("b");
  a.received.length = 0;
  for (const text of ["one", "two", "three"]) room.handle("b", chat(text));
  room.leave("b");
  join("b");
  room.handle("b", chat("four"));
  assert.deepEqual(
    ofType(a.received, "chat").map((m) => m.text),
    ["one", "two", "three"],
  );
  // the bucket still refills with time (2 s per account-chat token)
  clock.t = 2000;
  room.handle("b", chat("five"));
  assert.equal(ofType(a.received, "chat").at(-1)?.text, "five");
});

test("chat is filtered, attributed, rate limited per account type and logged raw for reports", () => {
  const { room, clock, join } = setup();
  const a = join("a");
  join("b");
  join("g", { isGuest: true });
  a.received.length = 0;

  for (const text of ["one", "two faggot", "three", "four"])
    room.handle("b", chat(text));
  for (const text of ["g1", "g2", "g3"]) room.handle("g", chat(text));

  assert.deepEqual(
    ofType(a.received, "chat").map((m) => `${m.id}:${m.text}`),
    ["b:one", "b:two ******", "b:three", "g:g1", "g:g2"],
  );
  clock.t = 2000;
  room.handle("b", chat("five"));
  room.handle("g", chat("g4"));
  clock.t = 4000;
  room.handle("g", chat("g5"));
  assert.deepEqual(
    ofType(a.received, "chat")
      .slice(5)
      .map((m) => m.text),
    ["five", "g5"],
  );
  assert.deepEqual(room.recentChat(2), [
    { id: "b", name: "Name-b", text: "five", at: 2000 },
    { id: "g", name: "Name-g", text: "g5", at: 4000 },
  ]);
  assert.equal(room.recentChat(100)[1].text, "two faggot");
  assert.deepEqual(room.recentChat(0), []);
});

test("the report log keeps only the last 20 lines", () => {
  const { room, clock, join } = setup();
  join("a");
  for (let i = 0; i < 25; i++) {
    clock.t += 2000;
    room.handle("a", chat(`line ${i}`));
  }
  const log = room.recentChat(100);
  assert.equal(log.length, 20);
  assert.equal(log[0].text, "line 5");
});

test("emotes broadcast at 1 per second with a burst of 3", () => {
  const { room, clock, join } = setup();
  const a = join("a");
  join("b");
  a.received.length = 0;
  for (let i = 0; i < 5; i++) room.handle("b", emote("wave"));
  clock.t = 1000;
  room.handle("b", emote("dance"));
  assert.deepEqual(
    ofType(a.received, "emote").map((m) => `${m.id}:${m.emote}`),
    ["b:wave", "b:wave", "b:wave", "b:dance"],
  );
});

test("a blocked pair never receives each other's entities, profiles, chat or emotes", () => {
  const { room, join } = setup();
  const a = join("a");
  const b = join("b");
  const c = join("c");
  room.handle("b", update(entity("b")));
  a.received.length = 0;
  b.received.length = 0;

  room.block("a", "b");
  assert.deepEqual(a.received, [
    { type: "entity-leave", roomId: "plaza", id: "b" },
  ]);
  assert.deepEqual(b.received, [
    { type: "entity-leave", roomId: "plaza", id: "a" },
  ]);
  a.received.length = 0;
  b.received.length = 0;
  c.received.length = 0;

  room.handle("b", update(entity("b", { timestamp: 1 })));
  room.handle("b", chat("hi"));
  room.handle("b", emote("wave"));
  room.handle("a", update(entity("a", { timestamp: 1 })));
  room.handle("a", chat("hello"));
  room.handle("a", emote("wave"));
  assert.deepEqual(a.received, []);
  assert.deepEqual(b.received, []);
  assert.equal(c.received.length, 6);

  room.leave("b");
  assert.deepEqual(ofType(a.received, "entity-leave"), []);
  const b2 = join("b");
  assert.deepEqual(ofType(b2.received, "snapshot")[0].entities, []);
  assert.equal(
    ofType(b2.received, "profile").some((m) => m.id === "a"),
    false,
  );
  assert.equal(
    ofType(a.received, "profile").some((m) => m.id === "b"),
    false,
  );
});

test("only a present admin can kick or ban, and the target's socket is closed", () => {
  const { room, join } = setup();
  const admin = join("admin", { isAdmin: true });
  const a = join("a");
  const b = join("b");
  admin.received.length = 0;

  assert.equal(room.kick("a", "b"), false);
  assert.equal(room.ban("a", "b"), false);
  assert.equal(room.kick("admin", "admin"), false);
  assert.equal(room.kick("admin", "ghost"), false);
  assert.deepEqual(b.closed, []);

  assert.equal(room.kick("admin", "b"), true);
  assert.deepEqual(b.closed, ["kicked"]);
  assert.deepEqual(ofType(admin.received, "entity-leave"), [
    { type: "entity-leave", roomId: "plaza", id: "b" },
  ]);
  assert.equal(room.occupancy(), 2);
  assert.deepEqual(join("b").result, { ok: true });

  assert.equal(room.ban("admin", "a"), true);
  assert.deepEqual(a.closed, ["banned"]);
  assert.deepEqual(join("a").result, { ok: false, reason: "banned" });
  room.leave("a");
  assert.equal(room.occupancy(), 2);
});

test(`a socket is closed after ${MAX_INVALID_MESSAGES} invalid messages`, () => {
  const { room, join } = setup();
  const a = join("a");
  const b = join("b");
  for (let i = 1; i < MAX_INVALID_MESSAGES; i++) room.handle("b", "{");
  assert.deepEqual(b.closed, []);
  room.handle("b", chat("still fine"));
  room.handle("b", JSON.stringify({ type: "chat", text: "x".repeat(121) }));
  assert.deepEqual(b.closed, ["invalid-messages"]);
  assert.equal(room.occupancy(), 1);
  assert.ok(ofType(a.received, "entity-leave").some((m) => m.id === "b"));
});

test("leaving announces the departure once and unknown senders are ignored", () => {
  const { room, join } = setup();
  const a = join("a");
  const b = join("b");
  a.received.length = 0;
  room.handle("b", encodeClientMessage({ type: "leave" }));
  assert.deepEqual(b.closed, ["left"]);
  room.leave("b");
  room.handle("b", chat("ghost"));
  room.handle("nobody", chat("ghost"));
  assert.deepEqual(a.received, [
    { type: "entity-leave", roomId: "plaza", id: "b" },
    { type: "occupancy", roomId: "plaza", count: 1 },
  ]);
});

test("a send that throws drops that player while the broadcast continues", () => {
  const { room, join } = setup();
  const a = join("a");
  let fail = false;
  room.join(
    { id: "broken", name: "Broken", isGuest: false, isAdmin: false, look },
    () => {
      if (fail) throw new Error("socket gone");
    },
    () => {},
  );
  const c = join("c");
  a.received.length = 0;
  fail = true;
  assert.doesNotThrow(() => room.handle("c", chat("hello")));
  assert.equal(room.occupancy(), 2);
  assert.ok(ofType(a.received, "chat").length === 1);
  assert.equal(c.result.ok, true);
});

test("constructor rejects unknown rooms and bad capacities", () => {
  const now = () => 0;
  for (const options of [
    { roomId: "", now },
    { roomId: "nowhere", now },
    { roomId: "toString", now },
    { roomId: "plaza", capacity: 0, now },
    { roomId: "plaza", capacity: 1.5, now },
    { roomId: "plaza", capacity: 513, now },
  ])
    assert.throws(() => new RoomCore(options), TypeError);
  assert.equal(new RoomCore({ roomId: "velvet-room", now }).occupancy(), 0);
});

test("the walkable floor comes from the room definition", () => {
  const room = new RoomCore({ roomId: "velvet-room", now: () => 0 });
  const received: ServerMessage[] = [];
  const player = { isGuest: false, isAdmin: false, look };
  room.join(
    { ...player, id: "a", name: "Alpha" },
    (raw) => {
      const message = decodeServerMessage(raw);
      if (message) received.push(message);
    },
    () => {},
  );
  room.join(
    { ...player, id: "b", name: "Bravo" },
    () => {},
    () => {},
  );
  room.handle("b", update(entity("b", { x: -20, z: 0 })));
  assert.deepEqual(
    ofType(received, "delta").map((m) => [m.entity.x, m.entity.z]),
    [[-5.3, 0]],
  );
});

test("capacity defaults to 60", () => {
  const { join } = setup();
  for (let i = 0; i < 60; i++) assert.equal(join(`p${i}`).result.ok, true);
  assert.deepEqual(join("late").result, { ok: false, reason: "full" });
});

test("restore re-registers sockets silently after the room wakes from hibernation", () => {
  const room = new RoomCore({ roomId: "plaza", now: () => 0 });
  const received: string[] = [];
  const player = { isGuest: false, isAdmin: false, look };
  assert.equal(
    room.restore(
      { ...player, id: "a", name: "Alpha" },
      (raw) => received.push(raw),
      () => {},
    ),
    true,
  );
  room.restore(
    { ...player, id: "b", name: "Bravo" },
    () => {},
    () => {},
  );
  assert.equal(
    room.restore(
      { ...player, id: "b", name: "Bravo" },
      () => {},
      () => {},
    ),
    false,
  );
  assert.equal(
    room.restore(
      { ...player, id: "c", name: "" },
      () => {},
      () => {},
    ),
    false,
  );
  assert.deepEqual(received, []);
  assert.equal(room.occupancy(), 2);
  room.handle("b", update(entity("b")));
  assert.equal(decodeServerMessage(received[0])?.type, "delta");
});

test("look reports each occupant's current look", () => {
  const { room, join } = setup();
  join("a");
  assert.deepEqual(room.look("a"), look);
  room.handle(
    "a",
    encodeClientMessage({
      type: "join",
      roomId: "plaza",
      name: "Alpha",
      look: otherLook,
      entity: entity("a"),
    }),
  );
  assert.deepEqual(room.look("a"), otherLook);
  assert.equal(room.look("nobody"), null);
});

test("a join message with a shape-valid but non-catalog look counts as invalid", () => {
  const { room, join } = setup();
  const a = join("a");
  const b = join("b");
  a.received.length = 0;
  const raw = encodeClientMessage({
    type: "join",
    roomId: "plaza",
    name: "Bravo",
    look: { hair: "bob" },
    entity: entity("b"),
  });
  for (let i = 0; i < MAX_INVALID_MESSAGES; i++) room.handle("b", raw);
  assert.deepEqual(
    a.received.filter((m) => m.type === "profile"),
    [],
  );
  assert.deepEqual(b.closed, ["invalid-messages"]);
});

test("no client message can kick or ban, even from an admin's socket", () => {
  const { room, join } = setup();
  const admin = join("admin", { isAdmin: true });
  const target = join("t");
  for (const raw of [
    JSON.stringify({ type: "kick", targetId: "t" }),
    JSON.stringify({ type: "ban", targetId: "t" }),
    JSON.stringify({ type: "join", isAdmin: true, targetId: "t" }),
  ]) {
    room.handle("admin", raw);
    room.handle("t", raw);
  }
  assert.deepEqual(target.closed, []);
  assert.deepEqual(admin.closed, []);
  assert.equal(room.occupancy(), 2);
  // A non-admin calling the moderation API directly is refused.
  assert.equal(room.kick("t", "admin"), false);
  assert.equal(room.ban("t", "admin"), false);
  assert.deepEqual(admin.closed, []);
});

test("enforceBan removes a player the gateway banned and keeps them out", () => {
  const { room, join } = setup();
  const watcher = join("w");
  const target = join("t");
  watcher.received.length = 0;
  assert.equal(room.enforceBan("t"), true);
  assert.deepEqual(target.closed, ["banned"]);
  assert.deepEqual(
    watcher.received.filter((m) => m.type === "entity-leave"),
    [{ type: "entity-leave", roomId: "plaza", id: "t" }],
  );
  assert.deepEqual(join("t").result, { ok: false, reason: "banned" });
  // Banning someone who is not here still keeps them out of this copy.
  assert.equal(room.enforceBan("absent"), false);
  assert.deepEqual(join("absent").result, { ok: false, reason: "banned" });
});

test("city room traffic requires an accepted position on both ends", () => {
  const { room, join } = setup(undefined, "city");
  const a = join("a");
  room.handle("a", update(entity("a", { x: 0, z: 0 })));
  const b = join("b");
  assert.deepEqual(ofType(b.received, "snapshot")[0]?.entities, []);
  assert.deepEqual(ofType(a.received, "profile"), []);
  assert.deepEqual(ofType(b.received, "profile"), []);

  // A rejected initial position doesn't make a player visible.
  room.handle("b", update(entity("b", { x: 50_000, z: 0 })));
  const before = [a.received.length, b.received.length];
  for (const id of ["a", "b"]) {
    room.handle(id, chat("hello"));
    room.handle(id, emote("wave"));
    room.handle(id, street(NOTE));
  }
  room.handle("a", update(entity("a", { x: 1, z: 0, timestamp: 1 })));
  assert.deepEqual([a.received.length, b.received.length], before);

  room.handle("b", update(entity("b", { x: 2, z: 0, timestamp: 1 })));
  assert.deepEqual(
    a.received.slice(before[0]).map((message) => message.type),
    ["profile", "delta"],
  );
  assert.deepEqual(
    b.received.slice(before[1]).map((message) => message.type),
    ["profile", "delta"],
  );
  room.handle("b", chat("nearby"));
  assert.equal(ofType(a.received, "chat").at(-1)?.text, "nearby");
});

test("in the city, players only hear about those within reach", () => {
  const { room, clock, join } = setup(undefined, "city");
  const a = join("a");
  const b = join("b");
  room.handle("a", update(entity("a", { x: 0, z: 0 })));
  clock.t = 1000;
  // b first appears across town, outside a's interest radius.
  room.handle("b", update(entity("b", { x: 300, z: 0, timestamp: 1 })));
  assert.deepEqual(ofType(a.received, "profile"), []);
  assert.deepEqual(ofType(b.received, "profile"), []);
  const quiet = a.received.length;
  clock.t = 2000;
  room.handle("b", update(entity("b", { x: 290, z: 0, timestamp: 2 })));
  room.handle("b", chat("anyone here?"));
  assert.equal(a.received.length, quiet, "nothing from b while far away");
  // b drives back into range: a gets b's profile and where b is
  clock.t = 3000;
  room.handle("b", update(entity("b", { x: 200, z: 0, timestamp: 3 })));
  clock.t = 4000;
  room.handle(
    "b",
    update(entity("b", { x: INTEREST_RADIUS - 5, z: 0, timestamp: 4 })),
  );
  const back = a.received.slice(quiet);
  assert.deepEqual(
    back.map((m) => m.type),
    ["profile", "delta"],
  );
  assert.equal(ofType(b.received, "profile").at(-1)?.id, "a");
  // a little past the edge still counts, so the border doesn't flicker
  clock.t = 5000;
  room.handle(
    "b",
    update(entity("b", { x: INTEREST_RADIUS + 5, z: 0, timestamp: 5 })),
  );
  assert.equal(a.received.at(-1)?.type, "delta");
});

test("a game move goes only to its player, never through a block", () => {
  const { room, join } = setup();
  const a = join("a");
  const b = join("b");
  const c = join("c");
  const move = (to: string) =>
    encodeClientMessage({ type: "game", to, data: '{"k":"draw"}' });
  room.handle("a", move("b"));
  assert.deepEqual(ofType(b.received, "game"), [
    { type: "game", roomId: "plaza", from: "a", data: '{"k":"draw"}' },
  ]);
  assert.equal(ofType(c.received, "game").length, 0);
  room.block("b", "a");
  room.handle("a", move("b"));
  assert.equal(ofType(b.received, "game").length, 1);
  // nobody by that id: dropped
  room.handle("a", move("zz"));
  assert.equal(ofType(a.received, "game").length, 0);
});

const NOTE = '{"k":"walker","i":3,"t":1000.5,"speed":9,"dir":0.4}';
const street = (data: string) => encodeClientMessage({ type: "street", data });

test("a street note goes to everyone who sees its sender, never back, never through a block", () => {
  const { room, join } = setup();
  const a = join("a");
  const b = join("b");
  const c = join("c");
  room.block("c", "a");
  room.handle("a", street(NOTE));
  assert.deepEqual(ofType(b.received, "street"), [
    { type: "street", roomId: "plaza", id: "a", data: NOTE },
  ]);
  assert.equal(ofType(a.received, "street").length, 0);
  assert.equal(ofType(c.received, "street").length, 0);
});

test("a street note that is not one is never relayed, and the limit holds", () => {
  const { room, clock, join } = setup();
  join("a");
  const b = join("b");
  room.handle("a", street('{"k":"walker","i":-1,"t":1,"speed":9,"dir":0}'));
  room.handle("a", street("hello"));
  assert.equal(ofType(b.received, "street").length, 0);
  // noise in an otherwise good note is stripped before it reaches anyone
  room.handle("a", street(`${NOTE.slice(0, -1)},"x":"<b>"}`));
  assert.equal(ofType(b.received, "street")[0].data, NOTE);
  for (let i = 0; i < 40; i++) room.handle("a", street(NOTE));
  const sent = ofType(b.received, "street").length;
  assert.ok(sent < 15, `${sent} relayed in one instant`);
  clock.t += 5000;
  room.handle("a", street(NOTE));
  assert.equal(ofType(b.received, "street").length, sent + 1);
});

test("street notes that are not notes count as invalid frames, until the socket is closed", () => {
  const { room, join } = setup();
  const a = join("a");
  for (let i = 0; i < 10; i++) room.handle("a", street("{}"));
  assert.deepEqual(a.closed, ["invalid-messages"]);
});

test("a well-buzzed player's chat goes out slurred; a sober one's untouched", () => {
  const { room, join } = setup();
  const a = join("a");
  join("b");
  join("c");
  room.handle("b", update(entity("b", { action: "idle~3" })));
  room.handle("c", update(entity("c", { action: "idle" })));
  a.received.length = 0;
  const line = "hello everyone, so good to see you all out tonight";
  room.handle("b", chat(line));
  room.handle("c", chat(line));
  const [fromB, fromC] = ofType(a.received, "chat").map((m) => m.text);
  assert.notEqual(fromB, line);
  // only letters stretch: squeeze the repeats and it reads the same
  const squeeze = (t = "") => t.replace(/(.)\1+/g, "$1");
  assert.equal(squeeze(fromB), squeeze(line));
  assert.equal(fromC, line);
  // the report log keeps what was typed
  assert.equal(room.recentChat(2)[0]?.text, line);
});

// ---- an apartment copy: its owner's home, open to friends when unlocked ----

function homeSetup() {
  const clock = { t: 0 };
  const room = new RoomCore({
    roomId: "apartment",
    owner: "owner",
    now: () => clock.t,
  });
  function join(id: string) {
    const received: ServerMessage[] = [];
    const closed: CloseReason[] = [];
    const result = room.join(
      { id, name: `Name-${id}`, isGuest: false, isAdmin: false, look },
      (raw) => {
        const message = decodeServerMessage(raw);
        assert.ok(message);
        received.push(message);
      },
      (reason) => closed.push(reason),
    );
    return { id, result, received, closed };
  }
  return { room, join };
}
const layout = (locked: boolean) =>
  encodeClientMessage({
    type: "home",
    home: {
      locked,
      guests: "use",
      furniture: [{ id: "bed", cell: [1, 2], rotation: 0 }],
    },
  });

test("nobody comes in to an apartment while its owner is out", () => {
  const { join } = homeSetup();
  assert.deepEqual(join("friend").result, { ok: false, reason: "closed" });
});

test("a locked apartment keeps visitors out, an unlocked one lets them in with the layout", () => {
  const { room, join } = homeSetup();
  assert.deepEqual(join("owner").result, { ok: true });
  room.handle("owner", layout(true));
  assert.deepEqual(join("friend").result, { ok: false, reason: "closed" });
  room.handle("owner", layout(false));
  const friend = join("friend");
  assert.deepEqual(friend.result, { ok: true });
  const homes = ofType(friend.received, "home");
  assert.equal(homes.length, 1);
  assert.equal(homes[0]?.home.furniture.length, 1);
});

test("enforcing a ban in an apartment disconnects its visitor", () => {
  const { room, join } = homeSetup();
  const owner = join("owner");
  room.handle("owner", layout(false));
  const visitor = join("visitor");
  assert.deepEqual(visitor.result, { ok: true });

  assert.equal(room.enforceBan("visitor"), true);
  assert.deepEqual(visitor.closed, ["banned"]);
  assert.deepEqual(owner.closed, []);
  assert.deepEqual(room.ids(), ["owner"]);
  assert.deepEqual(join("visitor").result, { ok: false, reason: "banned" });
});

test("locking up or leaving sends visitors home", () => {
  const { room, join } = homeSetup();
  join("owner");
  room.handle("owner", layout(false));
  const friend = join("friend");
  room.handle("owner", layout(true));
  assert.deepEqual(friend.closed, ["closed"]);
  room.handle("owner", layout(false));
  const again = join("friend");
  room.leave("owner");
  assert.deepEqual(again.closed, ["closed"]);
});

test("only the owner sets the layout; a bad layout is refused", () => {
  const { room, join } = homeSetup();
  join("owner");
  room.handle("owner", layout(false));
  const friend = join("friend");
  // a visitor trying to lock the owner out of their own visit: ignored
  room.handle("friend", layout(true));
  assert.deepEqual(friend.closed, []);
  // furniture that isn't in the catalog: the layout stays as it was
  room.handle(
    "owner",
    encodeClientMessage({
      type: "home",
      home: {
        locked: true,
        guests: "use",
        furniture: [{ id: "throne", cell: [0, 0] }],
      },
    }),
  );
  assert.deepEqual(friend.closed, []);
});

test("an ordinary room ignores home layouts", () => {
  const { room, join } = setup();
  const a = join("a");
  room.handle("a", layout(true));
  assert.deepEqual(a.closed, []);
});

// ---- using things in an apartment: lights and screens are shared ----

const LAMP = { id: "lamp", cell: [5, 3], rotation: 0 };
const NEON = { id: "wall-neon", cell: [4, 0], rotation: 0 };
const LAMP_KEY = "lamp@5,3";
const furnished = (
  guests: "look" | "use",
  pieces: Record<string, unknown>[] = [LAMP, NEON],
) =>
  encodeClientMessage({
    type: "home",
    home: {
      locked: false,
      guests,
      furniture: [
        ...pieces,
        { id: "fridge", cell: [6, 1], rotation: 0 },
        { id: "plant", cell: [0, 3], rotation: 0 },
      ],
    },
  });
const use = (key: string) => encodeClientMessage({ type: "use", key });
const offs = (received: ServerMessage[]) =>
  ofType(received, "pieces").map((m) => m.off);

function open(guests: "look" | "use") {
  const { room, join } = homeSetup();
  const owner = join("owner");
  room.handle("owner", furnished(guests));
  const friend = join("friend");
  return { room, join, owner, friend };
}

test("everyone who joins an apartment, the owner too, is told which lights are off", () => {
  const { room, join } = homeSetup();
  // the owner's client may hold a list from before it reconnected
  assert.deepEqual(offs(join("owner").received), [[]]);
  room.handle("owner", furnished("use"));
  const plain = setup();
  assert.deepEqual(offs(plain.join("a").received), []);
});

test("a guest and the owner flip the same light for everyone inside", () => {
  const { room, owner, friend } = open("use");
  room.handle("friend", use(LAMP_KEY));
  // each was told on arrival that nothing was off, then about the lamp
  assert.deepEqual(offs(owner.received), [[], [LAMP_KEY]]);
  assert.deepEqual(offs(friend.received), [[], [LAMP_KEY]]);
  // the owner flips it back on
  room.handle("owner", use(LAMP_KEY));
  assert.deepEqual(offs(friend.received), [[], [LAMP_KEY], []]);
  assert.deepEqual(offs(owner.received), [[], [LAMP_KEY], []]);
});

test("with guests set to look, a guest's use is ignored but the owner's works", () => {
  const { room, owner, friend } = open("look");
  room.handle("friend", use(LAMP_KEY));
  // only the arrival message: the owner was told nothing is off
  assert.deepEqual(offs(owner.received), [[]]);
  room.handle("owner", use(LAMP_KEY));
  assert.deepEqual(offs(friend.received), [[], [LAMP_KEY]]);
});

test("only a light or screen in the owner's layout can be flipped", () => {
  const { room, owner } = open("use");
  for (const key of [
    // personal pieces, one that does nothing, and ones that are not there
    "fridge@6,1",
    "plant@0,3",
    "lamp@0,0",
    "throne@1,1",
  ])
    room.handle("friend", use(key));
  // a key too long or empty never gets past the decoder
  for (const key of ["x".repeat(300), ""])
    room.handle("friend", JSON.stringify({ type: "use", key }));
  // only the arrival message: the owner was told nothing is off
  assert.deepEqual(offs(owner.received), [[]]);
});

test("someone who is not in the apartment can't flip anything, and ordinary rooms ignore it", () => {
  const { room, owner } = open("use");
  room.handle("stranger", use(LAMP_KEY));
  // only the arrival message: the owner was told nothing is off
  assert.deepEqual(offs(owner.received), [[]]);
  const plain = setup();
  const a = plain.join("a");
  plain.room.handle("a", use(LAMP_KEY));
  assert.deepEqual(offs(a.received), []);
  assert.deepEqual(a.closed, []);
});

test("someone who comes in later sees what is already switched off", () => {
  const { room, join } = open("use");
  room.handle("owner", use(LAMP_KEY));
  const late = join("late");
  assert.deepEqual(offs(late.received), [[LAMP_KEY]]);
  // nothing is off: still told, so a client reconnecting with an old list
  // drops it
  const { join: join2, room: room2 } = homeSetup();
  join2("owner");
  room2.handle("owner", furnished("use"));
  assert.deepEqual(offs(join2("early").received), [[]]);
});

test("a piece the owner removes or moves is back on for everyone", () => {
  const { room, owner, friend } = open("use");
  room.handle("friend", use(LAMP_KEY));
  room.handle("owner", use("wall-neon@4,0"));
  // the owner takes the lamp away and keeps the neon
  room.handle("owner", furnished("use", [NEON]));
  assert.deepEqual(offs(friend.received).at(-1), ["wall-neon@4,0"]);
  assert.deepEqual(offs(owner.received).at(-1), ["wall-neon@4,0"]);
});

test("the lights come back on when the owner goes out", () => {
  const { room, join } = homeSetup();
  join("owner");
  room.handle("owner", furnished("use"));
  room.handle("owner", use(LAMP_KEY));
  room.leave("owner");
  join("owner");
  room.handle("owner", furnished("use"));
  assert.deepEqual(offs(join("friend").received), [[]]);
});

test("flipping lights is rate limited per person", () => {
  const { room, owner } = open("use");
  for (let i = 0; i < 40; i++) room.handle("friend", use(LAMP_KEY));
  const flips = offs(owner.received).length;
  assert.ok(flips > 0 && flips < 40, `${flips} flips got through`);
  // the owner is limited separately: their own flip still works
  room.handle("owner", use("wall-neon@4,0"));
  assert.equal(offs(owner.received).length, flips + 1);
});

// the first walk-in's sidewalk, doorway and interior points in city meters
const firstWalkIn = (() => {
  const w = WALK_INS[0];
  assert.ok(w);
  const outside = pointOutFrom(w, 1.5);
  const door = w.aperture.center;
  const entry = cityPoint(w.floor, [
    w.floor.entrance[0],
    w.floor.entrance[1] - 1.6,
  ]);
  const center = cityPoint(w.floor, [0, 0]);
  // alongside the facade, clear of the doorway opening
  const wallOutside = pointOutFrom(w, 1.5, w.aperture.width);
  const wallInside = pointOutFrom(w, -1.5, w.aperture.width);
  assert.equal(walkInVenueAt(outside[0], outside[1]), null);
  assert.equal(walkInVenueAt(center[0], center[1]), w.venue);
  assert.equal(walkInVenueAt(entry[0], entry[1]), w.venue);
  return {
    venue: w.venue,
    outside,
    door,
    entry,
    center,
    wallOutside,
    wallInside,
  };
})();

test("the friend-presence browser route reaches the Velvet Room without rejected hops", () => {
  const { room, clock, join } = setup(undefined, "city");
  join("a");
  const route = [
    [8, 12],
    [8, -8],
    [56, -8],
    [104, -8],
    [112, -8],
    [112, -18],
    [112, -8],
  ] as const;
  for (const [x, z] of route) {
    clock.t += 2000;
    room.handle("a", update(entity("a", { x, z, timestamp: clock.t })));
    assert.deepEqual([room.entity("a")?.x, room.entity("a")?.z], [x, z]);
    assert.equal(room.venues().a, z === -18 ? "velvet-room" : "city");
  }
});

test("the browser route to Karaoke Loft follows clear streets and enters through its doorway", () => {
  const { room, clock, join } = setup(undefined, "city");
  join("a");
  const route = [
    [8, 12],
    [80, 48],
    [80, 44],
    [128, 44],
    [128, 66],
    [124.1, 66],
  ] as const;
  for (const [x, z] of route) {
    clock.t += 2_000;
    room.handle("a", update(entity("a", { x, z, timestamp: clock.t })));
  }
  assert.deepEqual(room.venues(), { a: "karaoke" });
});

test("city room enforces physical walk-in venue on venue-gated game relay invites", () => {
  const karaoke = WALK_INS.find((w) => w.venue === "karaoke");
  assert.ok(karaoke);
  const kOutside = pointOutFrom(karaoke, 1.5);
  const kWallOutside = pointOutFrom(karaoke, 1.5, karaoke.aperture.width);
  const kWallInside = pointOutFrom(karaoke, -1.5, karaoke.aperture.width);
  const kDoor = karaoke.aperture.center;
  const kEntry = cityPoint(karaoke.floor, [
    karaoke.floor.entrance[0],
    karaoke.floor.entrance[1] - 1.6,
  ]);
  const { room, clock, join } = setup(undefined, "city");
  const a = join("a");
  const b = join("b");
  const game = (to: string, data: string) =>
    encodeClientMessage({ type: "game", to, data });
  const move = (id: string, x: number, z: number, timestamp: number) =>
    room.handle(id, update(entity(id, { x, z, timestamp })));

  // both start outside Karaoke Loft on the sidewalk
  clock.t = 100;
  move("a", kWallOutside[0], kWallOutside[1], 1);
  move("b", kOutside[0], kOutside[1], 1);
  assert.deepEqual(room.venues(), { a: "city", b: "city" });

  // sidewalk duet-ask is dropped
  room.handle(
    "a",
    game("b", JSON.stringify({ k: "duet-ask", song: "saints" })),
  );
  assert.equal(b.received.filter((m) => m.type === "game").length, 0);

  // non-venue paired emote (hug) still relays on the city street
  room.handle("a", game("b", JSON.stringify({ k: "pair-invite", e: "hug" })));
  assert.equal(b.received.filter((m) => m.type === "game").length, 1);

  // b walks into Karaoke Loft; a tries to clip through the wall and is rejected
  clock.t = 500;
  move("b", kDoor[0], kDoor[1], 2);
  clock.t = 1000;
  move("b", kEntry[0], kEntry[1], 3);
  move("a", kWallInside[0], kWallInside[1], 2); // blocked by facade wall
  assert.deepEqual(room.venues(), { a: "city", b: "karaoke" });

  // a still cannot send duet-ask from outside; b's duet-ask to a is also dropped
  b.received.length = 0;
  a.received.length = 0;
  room.handle(
    "a",
    game("b", JSON.stringify({ k: "duet-ask", song: "saints" })),
  );
  room.handle(
    "b",
    game("a", JSON.stringify({ k: "duet-ask", song: "saints" })),
  );
  assert.equal(b.received.filter((m) => m.type === "game").length, 0);
  assert.equal(a.received.filter((m) => m.type === "game").length, 0);

  // a walks around to the doorway and enters: duet-ask and duet-yes now relay both ways
  clock.t = 1200;
  move("a", kOutside[0], kOutside[1], 3);
  clock.t = 1500;
  move("a", kDoor[0], kDoor[1], 4);
  clock.t = 2000;
  move("a", kEntry[0], kEntry[1], 5);
  assert.deepEqual(room.venues(), { a: "karaoke", b: "karaoke" });

  room.handle(
    "a",
    game("b", JSON.stringify({ k: "duet-ask", song: "saints" })),
  );
  room.handle("b", game("a", JSON.stringify({ k: "duet-yes" })));
  assert.equal(b.received.filter((m) => m.type === "game").length, 1);
  assert.equal(a.received.filter((m) => m.type === "game").length, 1);

  // a steps back out: duet-no and duet-done still relay cleanly
  clock.t = 2500;
  move("a", kDoor[0], kDoor[1], 6);
  clock.t = 3000;
  move("a", kOutside[0], kOutside[1], 7);
  b.received.length = 0;
  room.handle("a", game("b", JSON.stringify({ k: "duet-no" })));
  room.handle("a", game("b", JSON.stringify({ k: "duet-done", score: 12 })));
  assert.equal(b.received.filter((m) => m.type === "game").length, 2);

  // 18+ pass-joint stays blocked outside green-haze
  b.received.length = 0;
  room.handle(
    "a",
    game("b", JSON.stringify({ k: "pair-invite", e: "pass-joint" })),
  );
  assert.equal(b.received.filter((m) => m.type === "game").length, 0);
});

test("a city occupant's venue comes from walking through the doorway, not the client", () => {
  const { room, clock, join } = setup(undefined, "city");
  join("a");
  assert.deepEqual(room.venues(), { a: "city" });
  const before = room.venueRevision();
  clock.t = 100;
  room.handle(
    "a",
    update(
      entity("a", { x: firstWalkIn.outside[0], z: firstWalkIn.outside[1] }),
    ),
  );
  assert.deepEqual(room.venues(), { a: "city" });
  // step through the open doorway into the venue
  clock.t = 500;
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.door[0],
        z: firstWalkIn.door[1],
        timestamp: 1,
      }),
    ),
  );
  clock.t = 1000;
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.entry[0],
        z: firstWalkIn.entry[1],
        timestamp: 2,
      }),
    ),
  );
  assert.deepEqual(room.venues(), { a: firstWalkIn.venue });
  assert.equal(room.venueRevision(), before + 1);
  // staying put changes nothing
  clock.t = 1200;
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.entry[0],
        z: firstWalkIn.entry[1],
        timestamp: 3,
      }),
    ),
  );
  assert.equal(room.venueRevision(), before + 1);
  // walking further inside stays in the venue
  clock.t = 1800;
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.center[0],
        z: firstWalkIn.center[1],
        timestamp: 4,
      }),
    ),
  );
  assert.deepEqual(room.venues(), { a: firstWalkIn.venue });
  assert.equal(room.venueRevision(), before + 1);
  // walking back out through the doorway onto the sidewalk
  clock.t = 2500;
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.door[0],
        z: firstWalkIn.door[1],
        timestamp: 5,
      }),
    ),
  );
  clock.t = 3000;
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.outside[0],
        z: firstWalkIn.outside[1],
        timestamp: 6,
      }),
    ),
  );
  assert.deepEqual(room.venues(), { a: "city" });
  assert.equal(room.venueRevision(), before + 2);
});

test("teleporting directly into a walk-in or clipping through a wall is rejected and keeps the last legal position", () => {
  const { room, clock, join } = setup(undefined, "city");
  const watcher = join("w");
  room.handle(
    "w",
    update(
      entity("w", {
        x: firstWalkIn.wallOutside[0],
        z: firstWalkIn.wallOutside[1],
      }),
    ),
  );
  assert.ok(room.entity("w"));
  join("a");
  watcher.received.length = 0;
  const before = room.venueRevision();

  // First update directly inside a walk-in is rejected.
  clock.t = 100;
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.center[0],
        z: firstWalkIn.center[1],
        timestamp: 1,
      }),
    ),
  );
  assert.equal(room.entity("a"), null);
  assert.deepEqual(room.venues(), { w: "city", a: "city" });
  assert.equal(room.venueRevision(), before);
  assert.equal(ofType(watcher.received, "delta").length, 0);

  // Legitimate spawn outside the wall succeeds.
  clock.t = 200;
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.wallOutside[0],
        z: firstWalkIn.wallOutside[1],
        timestamp: 2,
      }),
    ),
  );
  const lastLegal = room.entity("a");
  assert.ok(lastLegal);
  assert.equal(ofType(watcher.received, "delta").length, 1);

  // Trying to clip straight through the front wall into the walk-in is rejected.
  clock.t = 2000;
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.wallInside[0],
        z: firstWalkIn.wallInside[1],
        timestamp: 3,
      }),
    ),
  );
  assert.deepEqual(room.entity("a"), lastLegal);
  assert.deepEqual(room.venues(), { w: "city", a: "city" });
  assert.equal(room.venueRevision(), before);
  assert.equal(ofType(watcher.received, "delta").length, 1);

  // Trying to jump diagonally through the wall to the center is also rejected.
  clock.t = 4000;
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.center[0],
        z: firstWalkIn.center[1],
        timestamp: 4,
      }),
    ),
  );
  assert.deepEqual(room.entity("a"), lastLegal);
  assert.deepEqual(room.venues(), { w: "city", a: "city" });
  assert.equal(room.venueRevision(), before);
});

test("city moves allow driving speeds on clear roads and reject excessive jumps", () => {
  const { room, clock, join } = setup(undefined, "city");
  join("driver");
  clock.t = 0;
  room.handle("driver", update(entity("driver", { x: 0, z: 0, timestamp: 1 })));
  // 95 m/s car at ~12 Hz (~8 m per 85 ms) stays valid along clear z = 0 road.
  let x = 0;
  for (let i = 2; i <= 6; i++) {
    clock.t += 85;
    x += 8;
    room.handle("driver", update(entity("driver", { x, z: 0, timestamp: i })));
    assert.equal(room.entity("driver")?.x, x);
  }
  const beforeJump = room.entity("driver");
  // Instant jump beyond step budget is rejected even on an open road.
  clock.t += 100;
  const tooFar = x + CITY_STEP_SLACK + MAX_CITY_SPEED * 0.1 + 5;
  room.handle(
    "driver",
    update(entity("driver", { x: tooFar, z: 0, timestamp: 7 })),
  );
  assert.deepEqual(room.entity("driver"), beforeJump);

  // Even after a long idle period, one single update cannot exceed MAX_CITY_STEP.
  clock.t += 60_000;
  room.handle(
    "driver",
    update(entity("driver", { x: x + MAX_CITY_STEP + 5, z: 0, timestamp: 8 })),
  );
  assert.deepEqual(room.entity("driver"), beforeJump);
});

test("an out-of-bounds city position is rejected and keeps the last legal position", () => {
  const { room, clock, join } = setup(undefined, "city");
  join("a");
  room.handle("a", update(entity("a", { x: 99_999, z: 99_999, timestamp: 1 })));
  assert.equal(room.entity("a"), null);
  assert.deepEqual(room.venues(), { a: "city" });

  clock.t = 100;
  room.handle("a", update(entity("a", { x: 0, z: 0, timestamp: 2 })));
  const legal = room.entity("a");
  assert.ok(legal);
  clock.t = 200;
  room.handle("a", update(entity("a", { x: 99_999, z: 99_999, timestamp: 3 })));
  assert.deepEqual(room.entity("a"), legal);
  assert.deepEqual(room.venues(), { a: "city" });
});

test("a room other than the city is its own venue and a leave drops the entry", () => {
  const { room, join } = setup(undefined, "plaza");
  join("a");
  assert.deepEqual(room.venues(), { a: "plaza" });
  room.leave("a");
  assert.deepEqual(room.venues(), {});
});

test("a restored occupant's venue is unknown until she moves, and the host is told", () => {
  const { room } = setup(undefined, "city");
  const before = room.venueRevision();
  assert.equal(
    room.restore(
      { id: "a", name: "Name-a", isGuest: false, isAdmin: false, look },
      () => undefined,
      () => undefined,
    ),
    true,
  );
  assert.deepEqual(room.venues(), { a: "city" });
  assert.equal(room.venueRevision(), before + 1);
});

test("restore preserves a stationary host's clamped entity across hibernation for late visitors and repeated joins", () => {
  const hostEntity = entity("host", { x: 1.5, z: -2.5, timestamp: 500 });
  const firstRoom = new RoomCore({ roomId: "plaza", now: () => 1000 });
  firstRoom.join(
    { id: "host", name: "Host", isGuest: false, isAdmin: false, look },
    () => undefined,
    () => undefined,
  );
  firstRoom.handle("host", update(hostEntity));
  const saved = firstRoom.entity("host");
  assert.deepEqual(saved, hostEntity);
  assert.equal(firstRoom.entity("nobody"), null);

  // Simulate hibernation wake: fresh RoomCore restored from socket attachment.
  const woken = new RoomCore({ roomId: "plaza", now: () => 2000 });
  const hostReceived: string[] = [];
  assert.equal(
    woken.restore(
      { id: "host", name: "Host", isGuest: false, isAdmin: false, look },
      (raw) => hostReceived.push(raw),
      () => undefined,
      saved ?? undefined,
    ),
    true,
  );
  assert.deepEqual(hostReceived, []);
  assert.deepEqual(woken.entity("host"), hostEntity);

  // First late visitor receives host's position in snapshot without host sending another update.
  const guest1: string[] = [];
  assert.deepEqual(
    woken.join(
      { id: "g1", name: "GuestOne", isGuest: true, isAdmin: false, look },
      (raw) => guest1.push(raw),
      () => undefined,
    ),
    { ok: true },
  );
  const snap1 = decodeServerMessage(guest1[0]);
  assert.equal(snap1?.type, "snapshot");
  assert.deepEqual(snap1?.type === "snapshot" ? snap1.entities : [], [
    hostEntity,
  ]);

  // Repeated join while host remains paused still gets the host's restored pose.
  const guest2: string[] = [];
  woken.join(
    { id: "g2", name: "GuestTwo", isGuest: true, isAdmin: false, look },
    (raw) => guest2.push(raw),
    () => undefined,
  );
  const snap2 = decodeServerMessage(guest2[0]);
  assert.equal(snap2?.type, "snapshot");
  assert.deepEqual(snap2?.type === "snapshot" ? snap2.entities : [], [
    hostEntity,
  ]);

  // Stale timestamp below restored entity is still rejected.
  woken.handle("host", update(entity("host", { x: 0, z: 0, timestamp: 499 })));
  assert.deepEqual(woken.entity("host"), hostEntity);
});

test("restore ignores out-of-bounds city entities, rejects mismatched ids, derives venue, and respects city visibility radius", () => {
  const room = new RoomCore({ roomId: "city", now: () => 0 });
  // Mismatched entity id is ignored rather than rejecting the socket.
  assert.equal(
    room.restore(
      {
        id: "mismatch",
        name: "Mismatch",
        isGuest: false,
        isAdmin: false,
        look,
      },
      () => undefined,
      () => undefined,
      entity("other", { x: 5, z: 5, timestamp: 100 }),
    ),
    true,
  );
  assert.equal(room.entity("mismatch"), null);

  // Far-away out-of-bounds position is ignored; valid outdoor & walk-in positions restore.
  const near = entity("near", { x: 0, z: 0, timestamp: 100 });
  const far = entity("far", { x: 50000, z: 50000, timestamp: 100 });
  const insideSaved = entity("inside", {
    x: firstWalkIn.center[0],
    z: firstWalkIn.center[1],
    timestamp: 100,
  });
  room.restore(
    { id: "near", name: "Near", isGuest: false, isAdmin: false, look },
    () => undefined,
    () => undefined,
    near,
  );
  room.restore(
    { id: "far", name: "Far", isGuest: false, isAdmin: false, look },
    () => undefined,
    () => undefined,
    far,
  );
  room.restore(
    { id: "inside", name: "Inside", isGuest: false, isAdmin: false, look },
    () => undefined,
    () => undefined,
    insideSaved,
  );
  assert.equal(room.entity("far"), null);
  assert.deepEqual(room.entity("inside"), insideSaved);
  assert.equal(room.venues().inside, firstWalkIn.venue);

  // The city snapshot is empty before the visitor moves. Once positioned,
  // the restored stationary neighbor is introduced with a profile and delta.
  const visitor: ServerMessage[] = [];
  room.join(
    { id: "vis", name: "Visitor", isGuest: true, isAdmin: false, look },
    (raw) => {
      const message = decodeServerMessage(raw);
      assert.ok(message);
      visitor.push(message);
    },
    () => undefined,
  );
  assert.deepEqual(ofType(visitor, "snapshot")[0]?.entities, []);
  room.handle("vis", update(entity("vis", { x: 0, z: 0, timestamp: 100 })));
  const profiles = ofType(visitor, "profile").map(({ id }) => id);
  assert.ok(profiles.includes("near"));
  assert.ok(!profiles.includes("mismatch") && !profiles.includes("far"));
  assert.deepEqual(
    ofType(visitor, "delta").find(({ entity }) => entity.id === "near")?.entity,
    near,
  );
});

test("an owner can update the aquarium that visitors see, but visitors cannot change it", () => {
  const { room, join } = homeSetup();
  join("owner");
  const home = {
    locked: false,
    guests: "use",
    furniture: [{ id: "aquarium-tank", cell: [0, 1], rotation: 0 }],
    aquascape: {
      fish: "tetra",
      plants: false,
      lighting: "warm",
      hardscape: "stone",
    },
  } as const;
  const first = {
    ...home,
    furniture: [{ id: "aquarium-tank", cell: [0, 1], rotation: 0 }],
  };
  room.handle("owner", JSON.stringify({ type: "home", home: first }));
  const friend = join("friend");
  assert.deepEqual(
    ofType(friend.received, "home").at(-1)?.home.aquascape,
    home.aquascape,
  );
  const next = { ...first, aquascape: { ...home.aquascape, fish: "betta" } };
  room.handle("owner", JSON.stringify({ type: "home", home: next }));
  assert.deepEqual(
    ofType(friend.received, "home").at(-1)?.home.aquascape,
    next.aquascape,
  );
  room.handle("friend", JSON.stringify({ type: "home", home: first }));
  const visitor = join("another");
  assert.deepEqual(
    ofType(visitor.received, "home").at(-1)?.home.aquascape,
    next.aquascape,
  );
});

test("city speed budget accumulates over time with bounded burst credit", () => {
  const { room, clock, join } = setup(undefined, "city");
  const driver = join("driver");
  clock.t = 0;
  room.handle("driver", update(entity("driver", { x: 0, z: 0, timestamp: 1 })));

  // First 100 ms: earns 10 m plus full burst credit (CITY_STEP_SLACK = 4 m) = 14 m available.
  assert.equal(CITY_STEP_SLACK, 4);
  clock.t = 100;
  room.handle(
    "driver",
    update(entity("driver", { x: 14, z: 0, timestamp: 2 })),
  );
  assert.equal(room.entity("driver")?.x, 14);

  // Next 100 ms: burst credit is spent, so only 10 m is earned (14 m rejected).
  clock.t = 200;
  driver.received.length = 0;
  room.handle(
    "driver",
    update(entity("driver", { x: 28, z: 0, timestamp: 3 })),
  );
  assert.equal(room.entity("driver")?.x, 14);
  // Sender receives authoritative delta back to resync after rejection.
  const resync = ofType(driver.received, "delta");
  assert.equal(resync.length, 1);
  assert.equal(resync[0]?.entity.x, 14);

  // Moving strictly within the earned 10 m succeeds.
  room.handle(
    "driver",
    update(entity("driver", { x: 24, z: 0, timestamp: 4 })),
  );
  assert.equal(room.entity("driver")?.x, 24);
});

test("trusted reconnect inside a walk-in succeeds within grace window and rejects untrusted/expired", () => {
  const { room, clock, join } = setup(undefined, "city");
  const a = join("a");
  clock.t = 0;
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.outside[0],
        z: firstWalkIn.outside[1],
        timestamp: 1,
      }),
    ),
  );
  clock.t = 400;
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.door[0],
        z: firstWalkIn.door[1],
        timestamp: 2,
      }),
    ),
  );
  clock.t = 800;
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.center[0],
        z: firstWalkIn.center[1],
        timestamp: 3,
      }),
    ),
  );
  assert.deepEqual(room.venues(), { a: firstWalkIn.venue });
  a.received.length = 0;

  // Disconnect and reconnect inside the grace window at the same interior spot.
  room.leave("a");
  clock.t += 5_000;
  join("a");
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.center[0],
        z: firstWalkIn.center[1],
        timestamp: 4,
      }),
    ),
  );
  assert.ok(room.entity("a"));
  assert.deepEqual(room.venues(), { a: firstWalkIn.venue });

  // After the grace window expires, direct interior spawn is rejected again.
  room.leave("a");
  clock.t += CITY_RECONNECT_GRACE_MS + 1;
  join("a");
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.center[0],
        z: firstWalkIn.center[1],
        timestamp: 5,
      }),
    ),
  );
  assert.equal(room.entity("a"), null);
  assert.deepEqual(room.venues(), { a: "city" });

  // Banned players lose their trusted reconnect snapshot.
  join("b");
  clock.t += 100;
  room.handle(
    "b",
    update(
      entity("b", {
        x: firstWalkIn.outside[0],
        z: firstWalkIn.outside[1],
        timestamp: 1,
      }),
    ),
  );
  clock.t += 400;
  room.handle(
    "b",
    update(
      entity("b", {
        x: firstWalkIn.door[0],
        z: firstWalkIn.door[1],
        timestamp: 2,
      }),
    ),
  );
  clock.t += 800;
  room.handle(
    "b",
    update(
      entity("b", {
        x: firstWalkIn.center[0],
        z: firstWalkIn.center[1],
        timestamp: 3,
      }),
    ),
  );
  room.enforceBan("b");
  assert.equal(room.entity("b"), null);
});

test("rejected wall-clip and post-gap step-cap moves send authoritative delta back to sender", () => {
  const { room, clock, join } = setup(undefined, "city");
  const a = join("a");
  clock.t = 0;
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.wallOutside[0],
        z: firstWalkIn.wallOutside[1],
        timestamp: 1,
      }),
    ),
  );
  const legal = room.entity("a");
  assert.ok(legal);
  a.received.length = 0;

  // Wall clip is rejected and sends back the last accepted delta.
  clock.t = 1000;
  room.handle(
    "a",
    update(
      entity("a", {
        x: firstWalkIn.wallInside[0],
        z: firstWalkIn.wallInside[1],
        timestamp: 2,
      }),
    ),
  );
  assert.deepEqual(room.entity("a"), legal);
  const wallResync = ofType(a.received, "delta");
  assert.equal(wallResync.length, 1);
  assert.deepEqual(wallResync[0]?.entity, legal);

  // Post-gap jump beyond MAX_CITY_STEP is also rejected with a resync delta.
  a.received.length = 0;
  clock.t += 60_000;
  room.handle(
    "a",
    update(
      entity("a", {
        x: legal.x + MAX_CITY_STEP + 10,
        z: legal.z,
        timestamp: 3,
      }),
    ),
  );
  assert.deepEqual(room.entity("a"), legal);
  const gapResync = ofType(a.received, "delta");
  assert.equal(gapResync.length, 1);
  assert.deepEqual(gapResync[0]?.entity, legal);
});

test("same-venue L-path corner turn succeeds around an outdoor blocker and respects budget", () => {
  const { room, clock, join } = setup(undefined, "city");
  join("walker");
  clock.t = 0;
  // [-34, 14] -> [-30, 18] straight sweep hits [-32, 16]; L-path via [-34, 18] is clear (8 m).
  room.handle(
    "walker",
    update(entity("walker", { x: -34, z: 14, timestamp: 1 })),
  );
  // Only ~2 m earned (4 m burst + 2 m = 6 m < 8 m cornerDist): rejected.
  clock.t = 20;
  room.handle(
    "walker",
    update(entity("walker", { x: -30, z: 18, timestamp: 2 })),
  );
  assert.equal(room.entity("walker")?.x, -34);

  // After 100 ms (10 m earned + 4 m burst = 14 m >= 8 m): accepted via L-path.
  clock.t = 100;
  room.handle(
    "walker",
    update(entity("walker", { x: -30, z: 18, timestamp: 3 })),
  );
  assert.equal(room.entity("walker")?.x, -30);
  assert.equal(room.entity("walker")?.z, 18);

  // Another player leaving after the grace window prunes expired snapshots.
  join("other");
  room.handle("other", update(entity("other", { x: 0, z: 0, timestamp: 1 })));
  room.leave("walker");
  clock.t += CITY_RECONNECT_GRACE_MS + 1;
  room.leave("other");
});

const walkMsg = (on: boolean) => encodeClientMessage({ type: "walk", on });
const voteMsg = (id: string, walk: number, mark: "slay" | "cute") =>
  encodeClientMessage({ type: "vote", id, walk, mark });

test("fashion show walk opens to visible occupants, tallies eligible votes, protects sole-voter privacy, and closes cleanly", () => {
  const { room, clock, join } = setup(undefined, "catwalk");
  const walker = join("w");
  const b = join("b");
  const c = join("c");
  const blocked = join("x");
  room.block("w", "x");

  // Open walk: b and c are eligible (voters = 2); blocked player x is not.
  room.handle("w", walkMsg(true));
  // Duplicate open is ignored.
  room.handle("w", walkMsg(true));
  assert.deepEqual(ofType(b.received, "walk"), [
    { type: "walk", roomId: "catwalk", id: "w", on: true, walk: 1 },
  ]);
  assert.deepEqual(ofType(c.received, "walk"), [
    { type: "walk", roomId: "catwalk", id: "w", on: true, walk: 1 },
  ]);
  assert.deepEqual(ofType(blocked.received, "walk"), []);

  // Late joiner is not eligible and cannot vote.
  const late = join("late");
  assert.deepEqual(ofType(late.received, "walk"), []);
  room.handle("late", voteMsg("w", 1, "slay"));

  // Self-vote, wrong walk number, and blocked voter are dropped silently.
  room.handle("w", voteMsg("w", 1, "slay"));
  room.handle("b", voteMsg("w", 99, "slay"));
  room.handle("x", voteMsg("w", 1, "slay"));

  // Valid votes from b and c; duplicate from b is dropped silently.
  room.handle("b", voteMsg("w", 1, "slay"));
  room.handle("b", voteMsg("w", 1, "cute"));
  room.handle("c", voteMsg("w", 1, "cute"));

  assert.deepEqual(ofType(walker.received, "tally"), [
    {
      type: "tally",
      roomId: "catwalk",
      id: "w",
      walk: 1,
      voters: 2,
      slay: 1,
      cute: 0,
    },
    {
      type: "tally",
      roomId: "catwalk",
      id: "w",
      walk: 1,
      voters: 2,
      slay: 1,
      cute: 1,
    },
  ]);

  // Mid-walk block stops verdict delivery across the blocked pair.
  room.block("w", "c");
  c.received.length = 0;

  room.handle("w", walkMsg(false));
  assert.deepEqual(ofType(walker.received, "verdict"), [
    {
      type: "verdict",
      roomId: "catwalk",
      id: "w",
      walk: 1,
      slay: 1,
      cute: 1,
      voters: 2,
    },
  ]);
  assert.deepEqual(ofType(b.received, "verdict"), [
    {
      type: "verdict",
      roomId: "catwalk",
      id: "w",
      walk: 1,
      slay: 1,
      cute: 1,
      voters: 2,
    },
  ]);
  assert.deepEqual(ofType(c.received, "verdict"), []);
  assert.deepEqual(ofType(b.received, "walk").at(-1), {
    type: "walk",
    roomId: "catwalk",
    id: "w",
    on: false,
    walk: 1,
  });

  // Vote on closed walk is dropped silently.
  room.handle("b", voteMsg("w", 1, "slay"));
  assert.equal(ofType(walker.received, "tally").length, 2);

  // Malformed vote counts as a refusal (10 close the socket).
  for (let i = 0; i < MAX_INVALID_MESSAGES; i++) {
    room.handle(
      "b",
      JSON.stringify({ type: "vote", id: "w", walk: 1, mark: "bad" }),
    );
  }
  assert.deepEqual(b.closed, ["invalid-messages"]);
  clock.t = 1;
});

test("sole eligible voter tally omits live counts; walk expires lazily after 30 s and closes on leave", () => {
  const { room, clock, join } = setup(undefined, "catwalk");
  const w = join("w");
  const b = join("b");

  // Sole eligible voter (voters === 1): tally omits slay/cute until verdict.
  room.handle("w", walkMsg(true));
  room.handle("b", voteMsg("w", 1, "slay"));
  assert.deepEqual(ofType(w.received, "tally"), [
    { type: "tally", roomId: "catwalk", id: "w", walk: 1, voters: 1 },
  ]);

  // Lazy expiry after 30 s triggers on the next message.
  clock.t = 30_000;
  room.handle("b", emote("wave"));
  assert.deepEqual(ofType(w.received, "verdict"), [
    {
      type: "verdict",
      roomId: "catwalk",
      id: "w",
      walk: 1,
      slay: 1,
      cute: 0,
      voters: 1,
    },
  ]);

  // Open a second walk (allowed within burst 2) and leave: broadcasts walk off, no verdict.
  w.received.length = 0;
  b.received.length = 0;
  room.handle("w", walkMsg(true));
  room.leave("w");
  assert.deepEqual(ofType(b.received, "walk").at(-1), {
    type: "walk",
    roomId: "catwalk",
    id: "w",
    on: false,
    walk: 2,
  });
  assert.deepEqual(ofType(w.received, "verdict"), []);
});

test("a look with a long wear code does not break joining for others", () => {
  // Three garments make a 76-character wear code: valid for validateLook but
  // longer than the 48-character default of isLookShape (issue #1852).
  const wear =
    "kwnet-at-pantyhose01#112233+frankyaye-mini-skirt-01#112233+sport-crop#112233";
  const { join, room } = setup();
  const first = join("a", { look: { ...DEFAULT_LOOK, wear } });
  assert.equal(first.result.ok, true);
  const second = join("b");
  assert.equal(second.result.ok, true);
  assert.equal(room.occupancy(), 2);
});

const battleStart = (opponentId: string, mode: "battle" | "duet" = "battle") =>
  encodeClientMessage({ type: "battle-start", opponentId, mode });
const battleVote = (battleId: number, pick: "a" | "b") =>
  encodeClientMessage({ type: "battle-vote", battleId, pick });
const battleReact = (battleId: number, kind: "fire" | "slay" | "encore") =>
  encodeClientMessage({ type: "battle-react", battleId, kind });
const battleEnd = (battleId: number, perf: number) =>
  encodeClientMessage({ type: "battle-end", battleId, perf });

test("dance battle runs only in pulse/roller-rink, snapshots eligible voters, rejects bad votes, and closes cleanly", () => {
  const wrongRoom = setup(undefined, "catwalk");
  const wA = wrongRoom.join("a");
  wrongRoom.join("b");
  wrongRoom.room.handle("a", battleStart("b"));
  assert.deepEqual(ofType(wA.received, "battle-state"), []);

  const { room, clock, join } = setup(undefined, "pulse");
  const a = join("a");
  const b = join("b");
  join("c");
  join("d");
  const blocked = join("x");
  room.block("a", "x");
  room.block("b", "x");

  room.handle("a", battleStart("b", "battle"));
  // Second concurrent battle is ignored.
  room.handle("c", battleStart("d", "battle"));
  assert.deepEqual(ofType(a.received, "battle-state"), [
    {
      type: "battle-state",
      roomId: "pulse",
      battleId: 1,
      a: "a",
      b: "b",
      mode: "battle",
      startedAt: clock.t,
      eligibleCount: 2,
    },
  ]);
  assert.deepEqual(ofType(blocked.received, "battle-state"), []);

  // Late joiner cannot vote.
  const late = join("late");
  room.handle("late", battleVote(1, "a"));
  // Self-votes and duplicate votes are dropped silently.
  room.handle("a", battleVote(1, "a"));
  room.handle("b", battleVote(1, "b"));
  room.handle("c", battleVote(1, "a"));
  room.handle("c", battleVote(1, "b"));
  room.handle("d", battleVote(1, "b"));
  room.handle("x", battleVote(1, "a"));
  // Reactions broadcast without sender id.
  room.handle("c", battleReact(1, "fire"));
  assert.deepEqual(ofType(a.received, "battle-react"), [
    { type: "battle-react", roomId: "pulse", battleId: 1, kind: "fire" },
  ]);

  // One battler ending does not close yet; both ending broadcasts verdict.
  room.handle("a", battleEnd(1, 80));
  assert.deepEqual(ofType(a.received, "battle-verdict"), []);
  room.handle("b", battleEnd(1, 72));
  assert.deepEqual(ofType(a.received, "battle-verdict"), [
    {
      type: "battle-verdict",
      roomId: "pulse",
      battleId: 1,
      votesA: 1,
      votesB: 1,
      voters: 2,
      reactions: 1,
    },
  ]);
  assert.deepEqual(ofType(b.received, "battle-verdict").length, 1);
  assert.deepEqual(ofType(late.received, "battle-verdict"), []);
});

test("dance battle expires lazily after 50 s and closes when a battler leaves", () => {
  const { room, clock, join } = setup(undefined, "roller-rink");
  const a = join("a");
  const b = join("b");
  join("c");

  room.handle("a", battleStart("b", "duet"));
  room.handle("c", battleVote(1, "a"));
  clock.t = 50_000;
  room.handle("c", emote("wave"));
  assert.deepEqual(ofType(a.received, "battle-verdict"), [
    {
      type: "battle-verdict",
      roomId: "roller-rink",
      battleId: 1,
      votesA: 1,
      votesB: 0,
      voters: 1,
      reactions: 0,
    },
  ]);

  a.received.length = 0;
  b.received.length = 0;
  room.handle("a", battleStart("b", "battle"));
  room.leave("a");
  assert.deepEqual(ofType(b.received, "battle-verdict"), [
    {
      type: "battle-verdict",
      roomId: "roller-rink",
      battleId: 2,
      votesA: 0,
      votesB: 0,
      voters: 1,
      reactions: 0,
    },
  ]);

  // Guard branches: missing/self opponent, wrong battleId, non-battler end, blocked react, rate limit.
  room.handle("a", battleStart("missing"));
  room.handle("b", battleStart("b"));
  room.handle("b", battleVote(99, "a"));
  room.handle("b", battleReact(99, "fire"));
  room.handle("b", battleEnd(99, 50));

  join("a");
  const blocked = join("x");
  room.block("a", "x");
  room.block("b", "x");
  room.handle("a", battleStart("b", "battle"));
  room.handle("x", battleReact(3, "slay"));
  assert.deepEqual(ofType(blocked.received, "battle-react"), []);
  room.handle("x", battleEnd(3, 100));
  // Both real battlers still close cleanly; a third start hits BATTLE_LIMIT (burst 2).
  room.handle("a", battleEnd(3, 60));
  room.handle("b", battleEnd(3, 65));
  assert.equal(ofType(b.received, "battle-verdict").length, 2);
});
