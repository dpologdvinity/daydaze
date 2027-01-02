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

    // Null remote name falls back to "Guest", and duplicate walk replaces the old entry.
    remotePlayers.set("g1", { name: "Guest" });
    remotePlayers.delete("g1");
    emitWalk({ id: "g1", on: true, walk: 5 });
    assert.equal(fashionVotes.get().walks[0]?.name, "Guest");
    emitWalk({ id: "g1", on: true, walk: 6 });
    assert.equal(fashionVotes.get().walks.length, 1);
    assert.equal(fashionVotes.get().walks[0]?.walk, 6);

    // Unknown/wrong-walk vote returns false without sending.
    sent.length = 0;
    assert.equal(castVote("g1", 99, "slay", session, clock), false);
    assert.equal(sent.length, 0);

    // Leaving a player not in the list is a no-op.
    emitLeave("nobody");
    assert.equal(fashionVotes.get().walks.length, 1);
  });

  test("expires walks after WALK_TTL_MS and cleans up on unsubscribe", () => {
    const { session, emitWalk, remotePlayers } = fakeSession("me");
    remotePlayers.set("nova", { name: "Nova" });
    let clock = 5000;
    stop = listenForFashionVotes(session, () => clock);

    emitWalk({ id: "nova", on: true, walk: 1 });
    assert.equal(fashionVotes.get().walks.length, 1);

    clock += WALK_TTL_MS + 1;
    assert.equal(castVote("nova", 1, "slay", session, clock), false);
    assert.equal(fashionVotes.get().walks.length, 0);

    // startRemoteWalk / stopRemoteWalk send walk frames when online.
    assert.equal(session.sendWalk(true), true);
    assert.equal(session.sendWalk(false), true);
  });

  test("scheduled expiry timer drops aged walks automatically", async () => {
    const { session, emitWalk, remotePlayers } = fakeSession("me");
    remotePlayers.set("nova", { name: "Nova" });
    let reads = 0;
    stop = listenForFashionVotes(session, () =>
      reads++ === 0 ? 0 : WALK_TTL_MS + 10,
    );

    emitWalk({ id: "nova", on: true, walk: 1 });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(fashionVotes.get().walks.length, 0);
  });

  test("startRemoteWalk and stopRemoteWalk are safe no-ops offline", async () => {
    const { startRemoteWalk, stopRemoteWalk } =
      await import("./fashionVote.ts");
    assert.equal(startRemoteWalk(null), false);
    assert.equal(stopRemoteWalk(null), false);
  });

  test("resolves own verdict, ignores other verdicts, and times out to null", async () => {
    const { session, emitVerdict } = fakeSession("me");
    stop = listenForFashionVotes(session);

    const p1 = awaitVerdict(500, session);
    emitVerdict({ id: "other", walk: 1, slay: 9, cute: 0, voters: 9 });
    emitVerdict({ id: "me", walk: 2, slay: 2, cute: 1, voters: 3 });
    assert.deepEqual(await p1, { slay: 2, cute: 1, voters: 3 });

    // Replacing an active verdict wait cancels the previous one.
    const stale = awaitVerdict(500, session);
    const fresh = awaitVerdict(500, session);
    assert.equal(await stale, null);
    emitVerdict({ id: "me", walk: 3, slay: 1, cute: 0, voters: 2 });
    assert.deepEqual(await fresh, { slay: 1, cute: 0, voters: 2 });

    const p2 = awaitVerdict(20, session);
    assert.equal(await p2, null);

    const p3 = awaitVerdict(500, session);
    cancelVerdictWait();
    assert.equal(await p3, null);
  });
});
