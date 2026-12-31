// The cook-off relay listener, score exchange and cancel over a stubbed
// session. Online suite: see online.harness.test.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "./online.harness.test.ts";
import {
  encodeCook,
  parseCook,
  type CookMessage,
} from "../../game/minigames/cookOff.ts";

runOnlineChild(import.meta.url);

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { onlineSession } = await import("./session.ts");
  const { peerCard } = await import("./peerCard.ts");
  const { setDevHour } = await import("../city/weather/daylight.ts");
  const {
    cookOff,
    listenForCookOffs,
    askToCook,
    answerCook,
    sendScore,
    endCookOff,
  } = await import("./cookOff.ts");
  const session = onlineSession();
  assert.ok(session);

  const handlers = new Map<string, (p: unknown) => void>();
  const sent: { to: string; m: CookMessage }[] = [];
  let sendOk = true;
  Object.assign(session, {
    sendGame: (to: string, data: string) => {
      const m = parseCook(data);
      assert.ok(m);
      sent.push({ to, m });
      return sendOk;
    },
    on: (ev: string, fn: (p: unknown) => void) => {
      handlers.set(ev, fn);
      return () => handlers.delete(ev);
    },
    remotePlayers: new Map([["rival", { name: "Rival" }]]),
  });
  const hear = (from: string, m: CookMessage) =>
    handlers.get("game")?.({ from, data: encodeCook(m) });
  const reset = () => {
    setDevHour(12);
    cookOff.set({ invite: null, asked: null, match: null, note: "" });
    peerCard.set({ mutes: [] });
    sent.length = 0;
    sendOk = true;
  };

  test("an invite shows with the sender's name, or is declined", () => {
    reset();
    const off = listenForCookOffs();
    hear("rival", { k: "cook-invite", seed: 5 });
    assert.deepEqual(cookOff.get().invite, {
      id: "rival",
      name: "Rival",
      seed: 5,
    });
    hear("nobody", { k: "cook-invite", seed: 6 });
    assert.equal(cookOff.get().invite?.name, "Guest");
    // muted, mid-match or after closing time: turned down
    cookOff.set({ invite: null });
    peerCard.set({ mutes: ["rival"] });
    hear("rival", { k: "cook-invite", seed: 7 });
    peerCard.set({ mutes: [] });
    cookOff.set({ match: { id: "x", name: "X", seed: 1, theirs: null } });
    hear("rival", { k: "cook-invite", seed: 7 });
    cookOff.set({ match: null });
    setDevHour(23);
    hear("rival", { k: "cook-invite", seed: 7 });
    assert.equal(cookOff.get().invite, null);
    assert.deepEqual(
      sent.map((s) => s.m.k),
      ["cook-stop", "cook-stop", "cook-stop"],
    );
    handlers.get("game")?.({ from: "rival", data: "junk" });
    off();
    assert.equal(handlers.size, 0);
  });

  test("an acceptance with the right seed starts the match", () => {
    reset();
    listenForCookOffs();
    askToCook("rival", "Rival");
    const asked = cookOff.get().asked;
    assert.ok(asked);
    hear("rival", { k: "cook-accept", seed: asked.seed + 1 });
    assert.equal(cookOff.get().match, null);
    hear("other", { k: "cook-accept", seed: asked.seed });
    assert.equal(cookOff.get().match, null);
    hear("rival", { k: "cook-accept", seed: asked.seed });
    assert.equal(cookOff.get().match?.theirs, null);
    assert.equal(cookOff.get().asked, null);
    assert.match(cookOff.get().note, /Rival is in/);
  });

  test("scores come from the opponent only; sending needs a match", () => {
    reset();
    listenForCookOffs();
    sendScore(10);
    assert.equal(sent.length, 0);
    cookOff.set({
      match: { id: "rival", name: "Rival", seed: 1, theirs: null },
    });
    hear("other", { k: "cook-score", score: 3 });
    assert.equal(cookOff.get().match?.theirs, null);
    hear("rival", { k: "cook-score", score: 9 });
    assert.equal(cookOff.get().match?.theirs, 9);
    sendScore(12);
    assert.deepEqual(sent[0], {
      to: "rival",
      m: { k: "cook-score", score: 12 },
    });
  });

  test("a stop ends whatever you had with that player", () => {
    reset();
    listenForCookOffs();
    cookOff.set({ asked: { id: "rival", name: "Rival", seed: 1 } });
    hear("rival", { k: "cook-stop" });
    assert.equal(cookOff.get().note, "Rival said not now.");
    cookOff.set({ invite: { id: "rival", name: "Rival", seed: 1 } });
    hear("rival", { k: "cook-stop" });
    assert.equal(cookOff.get().invite, null);
    cookOff.set({
      match: { id: "rival", name: "Rival", seed: 1, theirs: null },
    });
    hear("rival", { k: "cook-stop" });
    assert.equal(cookOff.get().match, null);
    assert.equal(cookOff.get().note, "Rival left the cook-off.");
  });

  test("someone leaving the room drops what you had with them", () => {
    reset();
    listenForCookOffs();
    const leave = (id: string) => handlers.get("leave")?.(id);
    cookOff.set({
      invite: { id: "a", name: "A", seed: 1 },
      asked: { id: "b", name: "B", seed: 1 },
      match: { id: "c", name: "C", seed: 1, theirs: null },
    });
    leave("a");
    leave("b");
    assert.equal(cookOff.get().invite, null);
    assert.equal(cookOff.get().asked, null);
    // a finished match (their score is in) survives their leaving
    cookOff.set({ match: { id: "c", name: "C", seed: 1, theirs: 4 } });
    leave("c");
    assert.equal(cookOff.get().match?.theirs, 4);
    cookOff.set({ match: { id: "c", name: "C", seed: 1, theirs: null } });
    leave("c");
    assert.equal(cookOff.get().match, null);
    assert.equal(cookOff.get().note, "C left the room.");
  });

  test("answering and ending tell the other player", () => {
    reset();
    answerCook(true);
    assert.equal(sent.length, 0);
    cookOff.set({ invite: { id: "rival", name: "Rival", seed: 3 } });
    answerCook(true);
    assert.deepEqual(sent[0]?.m, { k: "cook-accept", seed: 3 });
    assert.equal(cookOff.get().match?.id, "rival");
    cookOff.set({ asked: { id: "pal", name: "Pal", seed: 4 } });
    endCookOff();
    assert.deepEqual(
      sent.slice(1).map((s) => s.to),
      ["rival", "pal"],
    );
    assert.deepEqual(cookOff.get(), {
      invite: null,
      asked: null,
      match: null,
      note: "",
    });
  });

  test("an accept that could not be sent keeps the invite and says so", () => {
    reset();
    sendOk = false;
    cookOff.set({ invite: { id: "rival", name: "Rival", seed: 3 } });
    answerCook(true);
    assert.equal(cookOff.get().match, null);
    assert.equal(cookOff.get().invite?.id, "rival");
    assert.match(cookOff.get().note, /Could not accept/);
  });
}
