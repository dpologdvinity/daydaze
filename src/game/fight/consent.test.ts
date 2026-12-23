// A challenge is scoped to the selected opponent and a fresh match identity.
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_GAME_DATA } from "../../net/networkProtocol.ts";
import {
  parseFightMessage,
  receiveChallenge,
  type Challenge,
} from "./consent.ts";

const ask: Challenge = { peer: "alice", bout: "a123", phase: "asked" };

test("only the intended opponent and bout can accept or send moves", () => {
  const accept = { k: "fight-accept", bout: "a123" } as const;
  assert.equal(receiveChallenge(ask, "bob", accept, true), ask);
  assert.equal(
    receiveChallenge(ask, "alice", { ...accept, bout: "old" }, true),
    ask,
  );
  assert.equal(receiveChallenge(ask, "alice", accept, false), null);
  assert.deepEqual(receiveChallenge(ask, "alice", accept, true), {
    ...ask,
    phase: "active",
  });
});

test("a challenge requires a local acceptance before becoming active", () => {
  const invite = { k: "fight-invite", bout: "a123" } as const;
  assert.deepEqual(receiveChallenge(null, "alice", invite, true), {
    ...ask,
    phase: "invited",
  });
  assert.equal(receiveChallenge(null, "alice", invite, false), null);
  const pending = { ...ask, phase: "invited" } as const;
  assert.equal(
    receiveChallenge(
      pending,
      "alice",
      { k: "fight-accept", bout: "a123" },
      true,
    ),
    pending,
  );
  assert.equal(
    receiveChallenge(pending, "alice", { k: "fight-stop", bout: "a123" }, true),
    null,
  );
});

test("fight relay validates move names, bout identity and sequence", () => {
  const move = {
    k: "fight-move",
    bout: "a123",
    n: 1,
    move: "jab",
    at: 1000,
    inRange: true,
  };
  assert.deepEqual(parseFightMessage(JSON.stringify(move)), move);
  for (const bad of [
    { ...move, n: -1 },
    { ...move, move: "kick" },
    { ...move, at: "1000" },
    { ...move, bout: "" },
    { ...move, at: null },
    { ...move, inRange: "true" },
    { ...move, inRange: undefined },
  ]) {
    assert.equal(parseFightMessage(JSON.stringify(bad)), null);
  }
  assert.equal(parseFightMessage("not JSON"), null);
  assert.equal(parseFightMessage("null"), null);
  assert.equal(parseFightMessage("x".repeat(MAX_GAME_DATA + 1)), null);
  for (const k of ["fight-invite", "fight-accept", "fight-stop"] as const) {
    const handshake = { k, bout: "a123" };
    assert.deepEqual(parseFightMessage(JSON.stringify(handshake)), handshake);
  }
});

test("a relayed move is gated on consent, matching player, bout and next sequence", async () => {
  const { acceptsFightMove } = await import("./consent.ts");
  const message = {
    k: "fight-move",
    bout: "a123",
    n: 0,
    at: 1000,
    move: "jab",
    inRange: true,
  } as const;
  const active = { ...ask, phase: "active" } as const;
  assert.equal(acceptsFightMove(active, "alice", message, 0), true);
  assert.equal(acceptsFightMove(ask, "alice", message, 0), false);
  assert.equal(acceptsFightMove(active, "bob", message, 0), false);
  assert.equal(acceptsFightMove(active, "alice", message, 1), false);
  assert.equal(
    acceptsFightMove(active, "alice", { ...message, bout: "old" }, 0),
    false,
  );
});
