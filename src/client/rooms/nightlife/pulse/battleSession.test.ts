// Unit tests for the offline dance battle session: start, style match,
// repeat decay, combo x3, rival ramp, duet scoring, buzzer payout, and leave.
import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import { BATTLE_TOTAL_SECONDS } from "../../../../game/dance/battle.ts";
import { STYLE_MOVES } from "../../../../game/dance/venueDances.ts";
import { prizeDesk } from "../../../ui/state/prizeDesk.ts";
import {
  battle,
  leaveBattle,
  playMove,
  setDifficulty,
  startBattle,
  tickBattle,
} from "./battleSession.ts";

describe("battleSession", () => {
  const initialDesk = prizeDesk.get();

  afterEach(() => {
    leaveBattle();
    prizeDesk.set(initialDesk);
  });

  test("runs a full solo battle, tracks combos/repeats, and awards dance-battle prize", () => {
    prizeDesk.set({ pending: null, shown: null, queue: [], later: [] });
    setDifficulty("warm");
    startBattle("pulse", 1000, { mode: "battle" });
    const start = battle.get();
    assert.equal(start.phase, "active");
    assert.equal(start.difficulty, "warm");
    assert.ok(start.rival);

    const moves = STYLE_MOVES[start.rival.style];
    playMove(moves[0] ?? "groove", true);
    playMove(moves[1] ?? "hip-hop", true);
    playMove(moves[2] ?? "body-wave", true);
    assert.equal(battle.get().bestCombo, 3);
    assert.ok(battle.get().hypeA > 20);

    playMove(moves[0] ?? "groove", false);
    assert.match(battle.get().lastNote, /Repeat/);

    tickBattle(1000 + 10_000);
    assert.equal(battle.get().phase, "active");
    assert.ok(battle.get().hypeB > 0);

    tickBattle(1000 + BATTLE_TOTAL_SECONDS * 1000 + 1);
    const over = battle.get();
    assert.equal(over.phase, "over");
    assert.ok(over.result);
    assert.equal(prizeDesk.get().pending?.game, "dance-battle");
    assert.equal(prizeDesk.get().pending?.score, over.result.scoreA);
  });

  test("duet mode awards dance-duet with shared score", () => {
    prizeDesk.set({ pending: null, shown: null, queue: [], later: [] });
    startBattle("roller-rink", 2000, { mode: "duet", difficulty: "hot" });
    const start = battle.get();
    assert.equal(start.mode, "duet");
    tickBattle(2000 + BATTLE_TOTAL_SECONDS * 1000 + 1);
    const over = battle.get();
    assert.equal(over.phase, "over");
    assert.equal(over.result?.scoreA, over.result?.scoreB);
    assert.equal(over.result?.winner, "tie");
    assert.equal(prizeDesk.get().pending?.game, "dance-duet");
  });

  test("playMove and tickBattle are no-ops when idle", () => {
    leaveBattle();
    playMove("groove");
    tickBattle(5000);
    assert.equal(battle.get().phase, "off");
  });
});
