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
import { parseDuel, type DuelMessage } from "../../game/cards/duel.ts";

runOnlineChild(import.meta.url);

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { onlineSession } = await import("./session.ts");
  const { duel, answer, move } = await import("./duel.ts");
  const session = onlineSession();
  assert.ok(session);

  const sent: DuelMessage[] = [];
  let sendOk = true;
  Object.assign(session, {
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
  };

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
}
