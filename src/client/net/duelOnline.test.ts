// Crazy Eights duel answers and moves over a stubbed session: a message that
// could not be sent must not change the game. Online suite: see
// online.harness.test.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "./online.harness.test.ts";
import { deal } from "../../game/cards/crazyEights.ts";
import {
  encodeDuel,
  parseDuel,
  type DuelMessage,
} from "../../game/cards/duel.ts";

runOnlineChild(import.meta.url);

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { onlineSession } = await import("./session.ts");
  const { peerCard } = await import("./peerCard.ts");
  const { duel, answer, move, askToPlay, leaveTable, listenForDuels } =
    await import("./duel.ts");
  const session = onlineSession();
  assert.ok(session);

  const sent: DuelMessage[] = [];
  let sendOk = true;
  const handlers = new Map<string, (p: never) => void>();
  const fire = (ev: string, payload: unknown) => {
    const fn = handlers.get(ev);
    if (fn) Reflect.apply(fn, undefined, [payload]);
  };
  Object.assign(session, {
    on: (ev: string, fn: (p: never) => void) => {
      handlers.set(ev, fn);
      return () => handlers.delete(ev);
    },
    remotePlayers: new Map([["rival", { name: "Rival" }]]),
    sendGame: (_to: string, data: string) => {
      const m = parseDuel(data);
      assert.ok(m);
      sent.push(m);
      return sendOk;
    },
  });
  const reset = () => {
    duel.set({ invite: null, asked: null, game: null, note: "" });
    sent.length = 0;
    sendOk = true;
    peerCard.set({ mutes: [] });
  };
  const hear = (from: string, m: DuelMessage) =>
    fire("game", { from, data: encodeDuel(m) });
  const off = listenForDuels();

  test("an accept that could not be sent keeps the invite and says so", () => {
    reset();
    sendOk = false;
    duel.set({ invite: { id: "rival", name: "Rival", seed: 3 } });
    answer(true);
    assert.equal(duel.get().game, null);
    assert.equal(duel.get().invite?.id, "rival");
    assert.match(duel.get().note, /Could not accept/);
    sendOk = true;
    answer(true);
    assert.equal(duel.get().game?.seat, "guard");
    assert.equal(duel.get().invite, null);
  });

  test("a move that could not be sent leaves the table and move count alone", () => {
    reset();
    const table = deal(11);
    duel.set({
      game: { id: "rival", name: "Rival", seat: "you", table, moves: 0 },
    });
    sendOk = false;
    move({ k: "draw" });
    assert.equal(duel.get().game?.moves, 0);
    assert.equal(duel.get().game?.table, table);
    assert.match(duel.get().note, /Could not send your move/);
    sendOk = true;
    move({ k: "draw" });
    assert.equal(duel.get().game?.moves, 1);
  });

  test("invites show with the sender's name, unless muted or already playing", () => {
    reset();
    hear("rival", { k: "invite", seed: 5 });
    assert.deepEqual(duel.get().invite, {
      id: "rival",
      name: "Rival",
      seed: 5,
    });
    hear("nobody", { k: "invite", seed: 6 });
    assert.equal(duel.get().invite?.name, "Guest");
    duel.set({ invite: null });
    peerCard.set({ mutes: ["rival"] });
    hear("rival", { k: "invite", seed: 7 });
    assert.equal(duel.get().invite, null);
    assert.deepEqual(sent.at(-1), { k: "decline" });
    peerCard.set({ mutes: [] });
    duel.set({
      game: { id: "x", name: "X", seat: "you", table: deal(1), moves: 0 },
    });
    hear("rival", { k: "invite", seed: 7 });
    assert.equal(duel.get().invite, null);
    // garbage on the relay is ignored
    fire("game", { from: "rival", data: "nope" });
  });

  test("asking, then an accept or a decline from the one asked", () => {
    reset();
    sendOk = false;
    askToPlay("rival", "Rival");
    assert.equal(duel.get().asked, null);
    sendOk = true;
    askToPlay("rival", "Rival");
    const asked = duel.get().asked;
    assert.equal(asked?.id, "rival");
    hear("other", { k: "accept", seed: 1 });
    assert.equal(duel.get().game, null);
    hear("rival", { k: "accept", seed: 1 });
    assert.equal(duel.get().game?.seat, "you");
    assert.equal(duel.get().asked, null);
    reset();
    duel.set({ asked: { id: "rival", name: "Rival", seed: 2 } });
    hear("rival", { k: "decline" });
    assert.equal(duel.get().asked, null);
    assert.match(duel.get().note, /Rival can't play/);
  });

  test("declining an invite tells the sender", () => {
    reset();
    answer(false);
    assert.equal(sent.length, 0);
    duel.set({ invite: { id: "rival", name: "Rival", seed: 3 } });
    answer(false);
    assert.deepEqual(sent, [{ k: "decline" }]);
    assert.equal(duel.get().invite, null);
  });

  test("quits, numbered moves and leaving the room", () => {
    reset();
    const game = {
      id: "rival",
      name: "Rival",
      seat: "you" as const,
      table: deal(11),
      moves: 0,
    };
    duel.set({ game });
    hear("rival", { k: "quit" });
    assert.equal(duel.get().game, null);
    assert.match(duel.get().note, /left the table/);
    duel.set({ invite: { id: "rival", name: "Rival", seed: 3 } });
    hear("rival", { k: "quit" });
    assert.equal(duel.get().invite, null);
    // the other seat's move applies only when it is the next number
    duel.set({ game: { ...game, seat: "guard" } });
    hear("rival", { k: "draw", n: 5 });
    assert.equal(duel.get().game?.moves, 0);
    hear("rival", { k: "draw", n: 0 });
    assert.equal(duel.get().game?.moves, 1);
    // leaving the room ends the game, the invite and the ask
    const leave = (id: string) => fire("leave", id);
    leave("rival");
    assert.equal(duel.get().game, null);
    assert.match(duel.get().note, /left the room/);
    duel.set({
      invite: { id: "rival", name: "Rival", seed: 1 },
      asked: { id: "rival", name: "Rival", seed: 1 },
    });
    leave("rival");
    assert.equal(duel.get().invite, null);
    assert.equal(duel.get().asked, null);
  });

  test("leaving the table quits the game, or takes back an ask", () => {
    reset();
    duel.set({
      game: {
        id: "rival",
        name: "Rival",
        seat: "you",
        table: deal(1),
        moves: 0,
      },
    });
    leaveTable();
    assert.deepEqual(sent, [{ k: "quit" }]);
    assert.equal(duel.get().game, null);
    duel.set({ asked: { id: "rival", name: "Rival", seed: 1 } });
    leaveTable();
    assert.deepEqual(sent.at(-1), { k: "quit" });
    assert.equal(duel.get().asked, null);
    // after unsubscribing the relay is no longer heard
    off();
    assert.equal(handlers.size, 0);
  });
}
