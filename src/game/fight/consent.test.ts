// A challenge is scoped to the selected opponent and a fresh match identity.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  resetServerClock,
  syncServerClock,
  wallSeconds,
} from "../core/clock.ts";
import { MAX_GAME_DATA } from "../../net/networkProtocol.ts";
import { beginFight, chooseMove, stepFight } from "./combat.ts";
import {
  parseFightMessage,
  acceptsFightCommit,
  rebaseFightMoveTime,
  validFightMoveTime,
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

test("buffered fight moves use shared server time despite opposing device offsets", () => {
  const server = 1_700_000_000_000;
  const device = Date.now();
  try {
    syncServerClock(server, device);
    const sent = Math.round(wallSeconds() * 1000);
    // A second device is two minutes ahead, but its snapshot aligns it.
    syncServerClock(server + 100, device + 120_000);
    const received = Math.round((wallSeconds() + 120) * 1000);
    assert.ok(validFightMoveTime(sent, received - 500, received, 500));
    assert.equal(validFightMoveTime(sent, sent + 1, received, 500), false);
    assert.equal(
      validFightMoveTime(received + 251, sent, received, 500),
      false,
    );
    assert.equal(
      validFightMoveTime(received - 501, received - 1000, received, 500),
      false,
    );
  } finally {
    resetServerClock();
  }
});

test("both fighters use the receiving peer's committed range, after consent and matching sequence", () => {
  const active = { ...ask, phase: "active" } as const;
  const pending = { at: 1000, inRange: true };
  const commit = {
    k: "fight-commit",
    bout: "a123",
    n: 0,
    at: 1000,
    inRange: false,
  } as const;
  assert.deepEqual(parseFightMessage(JSON.stringify(commit)), commit);
  assert.ok(acceptsFightCommit(active, "alice", commit, pending, 0));
  assert.ok(
    acceptsFightCommit(
      active,
      "alice",
      { ...commit, inRange: true },
      pending,
      0,
    ),
  );
  assert.equal(
    acceptsFightCommit(
      active,
      "alice",
      { ...commit, inRange: true },
      { ...pending, inRange: false },
      0,
    ),
    false,
  );
  assert.equal(
    acceptsFightCommit(active, "alice", { ...commit, at: 1001 }, pending, 0),
    false,
  );
  assert.equal(acceptsFightCommit(active, "alice", commit, pending, 1), false);
  assert.equal(acceptsFightCommit(active, "bob", commit, pending, 0), false);
  assert.equal(
    acceptsFightCommit(active, "alice", { ...commit, bout: "old" }, pending, 0),
    false,
  );
  assert.equal(acceptsFightCommit(ask, "alice", commit, pending, 0), false);
  assert.equal(acceptsFightCommit(active, "alice", commit, null, 0), false);
  assert.equal(
    acceptsFightCommit(
      active,
      "alice",
      { k: "fight-stop", bout: "a123" },
      pending,
      0,
    ),
    false,
  );
  // Bounded forward rebase lets the receiver align a delayed move without
  // allowing backdating or unbounded future jumps.
  assert.ok(
    acceptsFightCommit(
      active,
      "alice",
      { ...commit, at: 1500 },
      pending,
      0,
      2_000,
    ),
  );
  assert.ok(
    acceptsFightCommit(
      active,
      "alice",
      { ...commit, at: 3000 },
      pending,
      0,
      2_000,
    ),
  );
  assert.equal(
    acceptsFightCommit(
      active,
      "alice",
      { ...commit, at: 3001 },
      pending,
      0,
      2_000,
    ),
    false,
  );
  assert.equal(
    acceptsFightCommit(
      active,
      "alice",
      { ...commit, at: 999 },
      pending,
      0,
      2_000,
    ),
    false,
  );
  assert.equal(
    acceptsFightCommit(
      active,
      "alice",
      { ...commit, at: 1500, inRange: true },
      { ...pending, inRange: false },
      0,
      2_000,
    ),
    false,
  );
});

test("rebaseFightMoveTime tolerates bounded lag and advances stale timestamps strictly past simulated", () => {
  const serverNow = 10_000;
  const maxLag = 2_000;
  // In window and ahead of simulated time: keeps original timestamp.
  assert.equal(rebaseFightMoveTime(9_800, 9_500, serverNow, maxLag), 9_800);
  // Exact boundaries.
  assert.equal(rebaseFightMoveTime(8_000, 9_500, serverNow, maxLag), 9_501);
  assert.equal(rebaseFightMoveTime(10_250, 9_500, serverNow, maxLag), 10_250);
  assert.equal(rebaseFightMoveTime(9_800, 10_249, serverNow, maxLag), 10_250);
  // At or older than simulated time within maxLag: rebases strictly after simulated.
  assert.equal(rebaseFightMoveTime(9_000, 9_500, serverNow, maxLag), 9_501);
  assert.equal(rebaseFightMoveTime(9_500, 9_500, serverNow, maxLag), 9_501);
  // Rejected when older than maxLag, too far ahead, rebased past window, or exceeding at + maxLag.
  assert.equal(rebaseFightMoveTime(7_999, 9_500, serverNow, maxLag), null);
  assert.equal(rebaseFightMoveTime(10_251, 9_500, serverNow, maxLag), null);
  assert.equal(rebaseFightMoveTime(9_800, 10_250, serverNow, maxLag), null);
  assert.equal(rebaseFightMoveTime(8_000, 10_000, serverNow, maxLag), null);
  // Symmetric maxFuture tolerates join-snapshot clock skew where the sender's
  // clock is ahead of the receiver's by more than 250 ms (#1627).
  assert.equal(
    rebaseFightMoveTime(10_589, 9_500, serverNow, maxLag, maxLag),
    10_589,
  );
  assert.equal(
    rebaseFightMoveTime(12_000, 9_500, serverNow, maxLag, maxLag),
    12_000,
  );
  assert.equal(
    rebaseFightMoveTime(12_001, 9_500, serverNow, maxLag, maxLag),
    null,
  );
  assert.equal(
    validFightMoveTime(10_589, 9_500, serverNow, maxLag, maxLag),
    true,
  );
  assert.equal(
    validFightMoveTime(12_001, 9_500, serverNow, maxLag, maxLag),
    false,
  );
});

test("delayed peer move rebased strictly past simulated converges across both peers", () => {
  // Peer B (who=1) already simulated its jab at t=1000 when Peer A's delayed
  // shove (who=0, sent at t=900) arrives at serverNow=1500.
  let peerB = beginFight(0, "sparring", true);
  peerB = chooseMove(peerB, 1, "jab", 1_000, true);
  assert.equal(peerB.now, 1_000);

  const commitAt = rebaseFightMoveTime(900, peerB.now, 1_500, 2_000);
  assert.equal(commitAt, 1_001);
  peerB = chooseMove(peerB, 0, "shove", commitAt, true);
  peerB = stepFight(peerB, 2_000, true);

  // Peer A held simulation at t=899 until fight-commit arrived with commitAt=1001,
  // then drained both commands in (at, who) order.
  let peerA = stepFight(beginFight(0, "sparring", true), 899, true);
  const queue = [
    { who: 0 as const, move: "shove" as const, at: commitAt, inRange: true },
    { who: 1 as const, move: "jab" as const, at: 1_000, inRange: true },
  ].sort((a, b) => a.at - b.at || a.who - b.who);
  for (const cmd of queue) {
    peerA = chooseMove(peerA, cmd.who, cmd.move, cmd.at, cmd.inRange);
  }
  peerA = stepFight(peerA, 2_000, true);

  assert.deepEqual(peerA, peerB);
});
