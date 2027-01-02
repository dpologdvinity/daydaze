// Tests for the paired-emote handshake (together.ts): invite, accept, stop,
// busy and muted answers, and a leaving player ending a pairing (runs online
// in a child process, with the session's relay stubbed).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "./online.harness.test.ts";
import type { PairMessage } from "../../game/dance/together.ts";
import { parsePairMessage, encodePair } from "../../game/dance/together.ts";

runOnlineChild(import.meta.url);

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { onlineSession } = await import("./session.ts");
  const { peerCard } = await import("./peerCard.ts");
  const { setWalkInVenue } = await import("../city/here.ts");
  const { pairUp, listenForPairs, askTogether, answerTogether, stopTogether } =
    await import("./together.ts");

  const session = onlineSession();
  assert.ok(session);
  const handlers = new Map<string, (p: never) => void>();
  const sent: { to: string; m: PairMessage }[] = [];
  let sends = true;
  let roomNow: { roomId: string; copy: number } = { roomId: "city", copy: 0 };
  Object.assign(session, {
    sendGame: (to: string, data: string) => {
      const m = parsePairMessage(data);
      assert.ok(m);
      sent.push({ to, m });
      return sends;
    },
    on: (ev: string, fn: (p: never) => void) => {
      handlers.set(ev, fn);
      return () => handlers.delete(ev);
    },
    room: () => roomNow,
    remotePlayers: new Map([["pal", { name: "Pal" }]]),
  });
  const fire = (ev: string, p: unknown) => {
    const fn = handlers.get(ev);
    if (fn) Reflect.apply(fn, undefined, [p]);
  };
  const msg = (from: string, m: PairMessage) =>
    fire("game", { from, data: encodePair(m) });
  const reset = () => {
    roomNow = { roomId: "city", copy: 0 };
    setWalkInVenue(null);
    pairUp.set({ invite: null, asked: null, pair: null, note: "" });
    peerCard.set({ mutes: [] });
    sent.length = 0;
    sends = true;
  };

  test("an invite shows, and accepting pairs as the follow", () => {
    reset();
    const off = listenForPairs();
    msg("pal", { k: "pair-invite", e: "hug" });
    assert.deepEqual(pairUp.get().invite, { id: "pal", name: "Pal", e: "hug" });
    answerTogether(true);
    assert.equal(pairUp.get().pair?.role, "follow");
    assert.deepEqual(sent.at(-1), {
      to: "pal",
      m: { k: "pair-accept", e: "hug" },
    });
    // the partner stopping ends it
    msg("pal", { k: "pair-stop" });
    assert.equal(pairUp.get().pair, null);
    off();
  });

  test("a muted, busy or 18+ invite is answered with a stop", () => {
    reset();
    const off = listenForPairs();
    peerCard.set({ mutes: ["pal"] });
    msg("pal", { k: "pair-invite", e: "hug" });
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "pair-stop" } });
    assert.equal(pairUp.get().invite, null);

    peerCard.set({ mutes: [] });
    msg("pal", { k: "pair-invite", e: "pass-joint" });
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "pair-stop" } });
    assert.equal(pairUp.get().invite, null);

    pairUp.set({ asked: { id: "other", name: "O", e: "hug" } });
    msg("pal", { k: "pair-invite", e: "hug" });
    assert.equal(sent.length, 3);
    off();
  });

  test("asking sends an invite; an accept pairs as the lead", () => {
    reset();
    const off = listenForPairs();
    sends = false;
    askTogether("pal", "Pal", "hug");
    assert.equal(pairUp.get().asked, null);
    sends = true;
    askTogether("pal", "Pal", "hug");
    assert.equal(pairUp.get().asked?.id, "pal");
    // an accept from someone else is ignored
    msg("stranger", { k: "pair-accept", e: "hug" });
    assert.ok(pairUp.get().asked);
    msg("pal", { k: "pair-accept", e: "hug" });
    assert.equal(pairUp.get().pair?.role, "lead");
    assert.equal(pairUp.get().asked, null);
    off();
  });

  test("a late accept for an emote no longer on offer is refused", () => {
    reset();
    const off = listenForPairs();
    pairUp.set({ asked: { id: "pal", name: "Pal", e: "pass-joint" } });
    msg("pal", { k: "pair-accept", e: "pass-joint" });
    assert.equal(pairUp.get().asked, null);
    assert.equal(pairUp.get().pair, null);
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "pair-stop" } });
    off();
  });

  test("a stop clears an ask, an invite or a pair; leaving does too", () => {
    reset();
    const off = listenForPairs();
    pairUp.set({ asked: { id: "pal", name: "Pal", e: "hug" } });
    msg("pal", { k: "pair-stop" });
    assert.equal(pairUp.get().note, "Pal said not now.");
    pairUp.set({ invite: { id: "pal", name: "Pal", e: "hug" } });
    msg("pal", { k: "pair-stop" });
    assert.equal(pairUp.get().invite, null);

    pairUp.set({ invite: { id: "pal", name: "Pal", e: "hug" } });
    fire("leave", "pal");
    assert.equal(pairUp.get().invite, null);
    pairUp.set({ asked: { id: "pal", name: "Pal", e: "hug" } });
    fire("leave", "pal");
    assert.equal(pairUp.get().asked, null);
    pairUp.set({
      pair: { id: "pal", name: "Pal", e: "hug", role: "lead", placed: true },
    });
    fire("leave", "pal");
    assert.equal(pairUp.get().pair, null);
    // a bad message is ignored
    fire("game", { from: "pal", data: "nope" });
    off();
  });

  test("declining, a stale invite and stopping send a stop", () => {
    reset();
    answerTogether(true); // no invite: nothing happens
    assert.equal(sent.length, 0);
    pairUp.set({ invite: { id: "pal", name: "Pal", e: "hug" } });
    answerTogether(false);
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "pair-stop" } });
    // an invite held for an emote that is no longer on offer can't be taken
    pairUp.set({ invite: { id: "pal", name: "Pal", e: "pass-joint" } });
    answerTogether(true);
    assert.equal(pairUp.get().pair, null);
    // stopping tells both the pair and anyone asked
    pairUp.set({
      pair: { id: "a", name: "A", e: "hug", role: "lead", placed: true },
      asked: { id: "b", name: "B", e: "hug" },
    });
    sent.length = 0;
    stopTogether();
    assert.deepEqual(
      sent.map((s) => s.to),
      ["a", "b"],
    );
    assert.equal(pairUp.get().pair, null);
  });

  test("adult emotes require both players in Green Haze", async () => {
    reset();
    const { setActiveTier } = await import("../../game/core/age.ts");
    setActiveTier("adult");
    setWalkInVenue("green-haze");
    const off = listenForPairs();
    try {
      // A local venue alone does not establish the peer's eligibility.
      askTogether("pal", "Pal", "pass-joint");
      assert.equal(pairUp.get().asked, null);
      assert.equal(sent.length, 0);
      msg("pal", { k: "pair-invite", e: "pass-joint" });
      assert.equal(pairUp.get().invite, null);
      assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "pair-stop" } });
      roomNow = { roomId: "green-haze", copy: 1 };
      askTogether("pal", "Pal", "pass-joint");
      assert.equal(pairUp.get().asked?.e, "pass-joint");
    } finally {
      off();
      setActiveTier("teen");
      reset();
    }
  });

  test("asking for an 18+ emote outside its tier/venue sends nothing", () => {
    reset();
    const off = listenForPairs();
    askTogether("pal", "Pal", "pass-joint");
    assert.equal(pairUp.get().asked, null);
    assert.equal(sent.length, 0);
    // even if a city walk-in reports green-haze, 13+ tier still blocks it
    setWalkInVenue("green-haze");
    askTogether("pal", "Pal", "pass-joint");
    assert.equal(pairUp.get().asked, null);
    assert.equal(sent.length, 0);
    off();
  });
}
