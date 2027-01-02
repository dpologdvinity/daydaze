// Unit tests for the Catwalk online fashion vote store: open walk tracking,
// single-vote enforcement, TTL expiry, leave/snapshot cleanup, and the
// walker's own pending verdict promise with timeout/cancel handling.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { afterEach, describe, test } from "node:test";
import type { SessionEvents } from "../../net/client/OnlineSession.ts";
import type { VoteMark } from "../../net/networkProtocol.ts";
import {
  awaitVerdict,
  cancelVerdictWait,
  castVote,
  fashionVotes,
  listenForFashionVotes,
  WALK_TTL_MS,
  type FashionVoteSession,
} from "./fashionVote.ts";

function fakeSession(selfId = "me") {
  const emitter = new EventEmitter();
  const sent: Array<
    | { kind: "walk"; on: boolean }
    | { kind: "vote"; id: string; walk: number; mark: VoteMark }
  > = [];
  const remotePlayers = new Map<string, { name: string }>();

  const session: FashionVoteSession = {
    identity: () => ({
      id: selfId,
      name: "Self",
      role: "user",
      isGuest: false,
      isAdmin: false,
    }),
    remotePlayers,
    on(event, listener) {
      emitter.on(event, listener);
      return () => {
        emitter.off(event, listener);
      };
    },
    sendWalk(onFlag: boolean) {
      sent.push({ kind: "walk", on: onFlag });
      return true;
    },
    sendVote(id: string, walk: number, mark: VoteMark) {
      sent.push({ kind: "vote", id, walk, mark });
      return true;
    },
  };

  return {
    session,
    emitWalk: (payload: SessionEvents["walk"]) => emitter.emit("walk", payload),
    emitVerdict: (payload: SessionEvents["verdict"]) =>
      emitter.emit("verdict", payload),
    emitLeave: (payload: SessionEvents["leave"]) =>
      emitter.emit("leave", payload),
    emitSnapshot: () =>
      emitter.emit("snapshot", {
        type: "snapshot",
        roomId: "catwalk",
        entities: [],
        time: 0,
      }),
    sent,
    remotePlayers,
  };
}

describe("fashionVote", () => {
  let stop: (() => void) | null = null;

  afterEach(() => {
    stop?.();
    stop = null;
    cancelVerdictWait();
    fashionVotes.set({ walks: [] });
  });

  test("offline listener clears store and vote/verdict are no-ops", async () => {
    stop = listenForFashionVotes(null);
    assert.deepEqual(fashionVotes.get().walks, []);
    assert.equal(castVote("a", 1, "slay", null), false);
    assert.equal(await awaitVerdict(10, null), null);
  });

  test("tracks open walks, ignores self, votes once, and clears on walk off / leave / snapshot", () => {
    const { session, emitWalk, emitLeave, emitSnapshot, sent, remotePlayers } =
      fakeSession("me");
    remotePlayers.set("nova", { name: "Nova" });
    remotePlayers.set("kai", { name: "Kai" });
    const clock = 1000;
    stop = listenForFashionVotes(session, () => clock);

    emitWalk({ id: "me", on: true, walk: 1 });
    assert.equal(fashionVotes.get().walks.length, 0);

    emitWalk({ id: "nova", on: true, walk: 2 });
    emitWalk({ id: "kai", on: true, walk: 3 });
    assert.deepEqual(
      fashionVotes.get().walks.map((w) => [w.id, w.name, w.walk, w.voted]),
      [
        ["nova", "Nova", 2, false],
        ["kai", "Kai", 3, false],
      ],
    );

    assert.equal(castVote("nova", 2, "slay", session, clock), true);
    assert.equal(castVote("nova", 2, "cute", session, clock), false);
    assert.deepEqual(sent, [
      { kind: "vote", id: "nova", walk: 2, mark: "slay" },
    ]);
    assert.equal(
      fashionVotes.get().walks.find((w) => w.id === "nova")?.voted,
      true,
    );

    emitWalk({ id: "nova", on: false, walk: 2 });
    assert.deepEqual(
      fashionVotes.get().walks.map((w) => w.id),
      ["kai"],
    );

    emitLeave("kai");
    assert.equal(fashionVotes.get().walks.length, 0);

    emitWalk({ id: "nova", on: true, walk: 4 });
    remotePlayers.delete("nova");
    emitSnapshot();
    assert.equal(fashionVotes.get().walks.length, 0);
  });

  test("expires walks after WALK_TTL_MS", () => {
    const { session, emitWalk, remotePlayers } = fakeSession("me");
    remotePlayers.set("nova", { name: "Nova" });
    let clock = 5000;
    stop = listenForFashionVotes(session, () => clock);

    emitWalk({ id: "nova", on: true, walk: 1 });
    assert.equal(fashionVotes.get().walks.length, 1);

    clock += WALK_TTL_MS + 1;
    assert.equal(castVote("nova", 1, "slay", session, clock), false);
    assert.equal(fashionVotes.get().walks.length, 0);
  });

  test("resolves own verdict, ignores other verdicts, and times out to null", async () => {
    const { session, emitVerdict } = fakeSession("me");
    stop = listenForFashionVotes(session);

    const p1 = awaitVerdict(500, session);
    emitVerdict({ id: "other", walk: 1, slay: 9, cute: 0, voters: 9 });
    emitVerdict({ id: "me", walk: 2, slay: 2, cute: 1, voters: 3 });
    assert.deepEqual(await p1, { slay: 2, cute: 1, voters: 3 });

    const p2 = awaitVerdict(20, session);
    assert.equal(await p2, null);

    const p3 = awaitVerdict(500, session);
    cancelVerdictWait();
    assert.equal(await p3, null);
  });
});
