// Integration through RoomCore's real codec, trusted positions and eligibility.
import { test } from "node:test";
import assert from "node:assert/strict";
import { RoomCore } from "./roomCore.ts";
import { DEFAULT_LOOK } from "../../src/game/avatar/look.ts";
import {
  WALK_INS,
  cityPoint,
  localPoint,
  pointOutFrom,
} from "../../src/game/city/buildings/walkIns.ts";
import {
  ACTIVITY_CHECKPOINTS,
  type ActivityCommand,
} from "../../src/net/activityProtocol.ts";
import {
  decodeServerMessage,
  encodeClientMessage,
  type ServerMessage,
} from "../../src/net/networkProtocol.ts";
import type { Vec2 } from "../../src/game/core/walk.ts";

function setup() {
  let now = 100;
  const room = new RoomCore({ roomId: "city", now: () => now });
  const museum = WALK_INS.find((w) => w.venue === "museum");
  assert.ok(museum);
  const floor = museum.floor;
  const received = new Map<string, ServerMessage[]>();
  function entity(id: string, point: Vec2) {
    const [x, z] = cityPoint(floor, point);
    return { id, x, z, yaw: 0, action: "idle", timestamp: now };
  }
  function add(id: string, point: Vec2 = [0, 0]) {
    const inbox: ServerMessage[] = [];
    received.set(id, inbox);
    assert.ok(
      room.restore(
        {
          id,
          name: "Player " + id,
          isGuest: false,
          isAdmin: false,
          look: DEFAULT_LOOK,
        },
        (raw) => {
          const message = decodeServerMessage(raw);
          assert.ok(message);
          inbox.push(message);
        },
        () => undefined,
        entity(id, point),
      ),
    );
  }
  function send(id: string, command: ActivityCommand) {
    now += 1000;
    room.handle(id, encodeClientMessage({ type: "activity", command }));
  }
  function move(id: string, point: Vec2) {
    now += 1000;
    room.handle(
      id,
      encodeClientMessage({ type: "update", entity: entity(id, point) }),
    );
  }
  function state(id: string) {
    return received
      .get(id)
      ?.filter(
        (m): m is Extract<ServerMessage, { type: "activity-state" }> =>
          m.type === "activity-state",
      )
      .at(-1);
  }
  return {
    room,
    outside: localPoint(museum.floor, pointOutFrom(museum, 1.5)),
    add,
    send,
    move,
    state,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

test("museum relay completes from accepted movement, times out, rematches and cancels privately", () => {
  const { room, add, send, move, state, advance } = setup();
  add("a");
  add("b");
  add("c");
  send("a", { action: "open", mode: "museum-relay" });
  const opened = state("a");
  assert.ok(opened?.session);
  const ref = { epoch: opened.epoch, id: opened.session.id, round: 1 };
  send("b", { ...ref, action: "join" });
  assert.equal(state("b")?.session, null);
  send("a", { ...ref, action: "invite", to: "b" });
  assert.equal(state("b")?.invite?.from, "a");
  assert.equal(state("c"), undefined);
  send("b", { ...ref, action: "decline" });
  assert.equal(state("b")?.invite, null);
  send("a", { ...ref, action: "invite", to: "b" });
  send("b", { ...ref, action: "join" });
  assert.equal(state("a")?.session?.members.length, 2);
  send("a", { ...ref, action: "role", role: "west-gallery" });
  send("b", { ...ref, action: "role", role: "east-gallery" });
  send("a", { ...ref, action: "ready", ready: true });
  send("b", { ...ref, action: "ready", ready: true });
  send("a", { ...ref, action: "start" });
  send("a", { ...ref, action: "start" });
  assert.equal(state("b")?.session?.phase, "running");
  move("a", ACTIVITY_CHECKPOINTS["east-gallery"]);
  assert.equal(state("b")?.session?.members[0]?.completed, false);
  move("a", ACTIVITY_CHECKPOINTS["west-gallery"]);
  move("a", ACTIVITY_CHECKPOINTS["west-gallery"]);
  move("b", ACTIVITY_CHECKPOINTS["east-gallery"]);
  assert.equal(state("a")?.session?.result, "completed");
  send("a", { ...ref, action: "rematch" });
  assert.equal(state("b")?.session?.round, 2);
  send("a", { ...ref, action: "cancel" });
  assert.equal(state("a")?.session?.round, 2);
  const next = { ...ref, round: 2 };
  send("a", { ...next, action: "ready", ready: true });
  send("b", { ...next, action: "ready", ready: true });
  send("a", { ...next, action: "start" });
  advance(31_000);
  move("c", [0, 0]);
  assert.equal(state("b")?.session?.result, "timed-out");
  room.leave("a");
  assert.equal(state("b")?.session, null);
  assert.equal(state("c"), undefined);
});

test("wrong epoch, block and rejected location prevent activity participation", () => {
  const { room, add, send, state, outside, move } = setup();
  add("a");
  add("b");
  add("outside", outside);
  send("outside", { action: "open", mode: "museum-relay" });
  assert.equal(state("outside")?.session, null);
  send("a", { action: "open", mode: "museum-relay" });
  const opened = state("a");
  assert.ok(opened?.session);
  const ref = { epoch: opened.epoch, id: opened.session.id, round: 1 };
  send("a", { ...ref, action: "invite", to: "outside" });
  assert.equal(state("outside")?.invite, null);
  send("a", { ...ref, epoch: "old", action: "invite", to: "b" });
  assert.equal(state("b"), undefined);
  send("a", { ...ref, action: "invite", to: "b" });
  room.block("a", "b");
  assert.equal(state("b")?.invite, null);
  send("b", { ...ref, action: "join" });
  assert.equal(state("b")?.session, null);
  send("a", { ...ref, action: "cancel" });
  assert.equal(state("a")?.session, null);
  send("a", { action: "sync" });
  assert.equal(state("a")?.epoch, ref.epoch);
  send("a", { action: "open", mode: "museum-relay" });
  assert.ok(state("a")?.session);
  move("a", [0, 4.6]);
  move("a", outside);
  assert.equal(state("a")?.session, null);
  const fresh = setup();
  fresh.add("a");
  fresh.send("a", { action: "open", mode: "museum-relay" });
  assert.notEqual(fresh.state("a")?.epoch, ref.epoch);
});
