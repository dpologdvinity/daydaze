// Unit tests for pure dance battle rules: round timeline, hype scoring with
// style bonus and repeat decay, deterministic NPC rivals and crowd verdicts,
// final 60/40 battle score, and winner tie-breaking.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  BATTLE_ROUNDS,
  BATTLE_TOTAL_SECONDS,
  battleScore,
  moveHype,
  npcBattleVerdict,
  npcRival,
  resolveWinner,
  roundAt,
} from "./battle.ts";
import { STYLE_MOVES } from "./venueDances.ts";

describe("dance battle timeline", () => {
  test("BATTLE_ROUNDS sum to BATTLE_TOTAL_SECONDS (45 s)", () => {
    const sum = BATTLE_ROUNDS.reduce((acc, r) => acc + r.seconds, 0);
    assert.equal(sum, 45);
    assert.equal(BATTLE_TOTAL_SECONDS, 45);
  });

  test("roundAt maps elapsed seconds to round, active spotlight, and remaining seconds", () => {
    assert.deepEqual(roundAt(-2), {
      round: 0,
      id: "warmup",
      spotlight: "a",
      remaining: 15,
      over: false,
    });
    assert.deepEqual(roundAt(0), {
      round: 0,
      id: "warmup",
      spotlight: "a",
      remaining: 15,
      over: false,
    });
    assert.deepEqual(roundAt(7.5), {
      round: 0,
      id: "warmup",
      spotlight: "b",
      remaining: 7.5,
      over: false,
    });
    assert.deepEqual(roundAt(15), {
      round: 1,
      id: "signature",
      spotlight: "b",
      remaining: 15,
      over: false,
    });
    assert.deepEqual(roundAt(22.5), {
      round: 1,
      id: "signature",
      spotlight: "a",
      remaining: 7.5,
      over: false,
    });
    assert.deepEqual(roundAt(30), {
      round: 2,
      id: "finale",
      spotlight: "both",
      remaining: 15,
      over: false,
    });
    assert.deepEqual(roundAt(45), {
      round: 2,
      id: "finale",
      spotlight: "both",
      remaining: 0,
      over: true,
    });
    assert.deepEqual(roundAt(99), {
      round: 2,
      id: "finale",
      spotlight: "both",
      remaining: 0,
      over: true,
    });
  });
});

describe("moveHype", () => {
  test("rewards venue style match, penalizes repeats, and caps combo multiplier", () => {
    const onStyle = moveHype("running-man", "hip-hop", [], false, 1);
    const offStyle = moveHype("charleston", "hip-hop", [], false, 1);
    assert.equal(onStyle.onStyle, true);
    assert.equal(offStyle.onStyle, false);
    assert.ok(onStyle.hype > offStyle.hype);
    assert.equal(onStyle.repeated, false);

    const repeated = moveHype(
      "running-man",
      "hip-hop",
      ["running-man"],
      false,
      1,
    );
    assert.equal(repeated.repeated, true);
    assert.ok(repeated.hype < onStyle.hype);
    assert.equal(repeated.nextCombo, 1);

    const beatHit = moveHype(
      "side-to-side",
      "hip-hop",
      ["running-man"],
      true,
      1,
    );
    assert.equal(beatHit.nextCombo, 2);
    assert.ok(beatHit.hype > onStyle.hype);

    const capped = moveHype("body-wave", "hip-hop", [], true, 5);
    assert.equal(capped.nextCombo, 3);
    assert.ok(capped.hype <= 15);
  });
});

describe("npcRival", () => {
  test("returns deterministic venue-appropriate rival plans", () => {
    const a = npcRival("pulse", 12345, "hot");
    const b = npcRival("pulse", 12345, "hot");
    assert.deepEqual(a, b);
    assert.ok(a.name.length > 0);
    assert.ok(a.moves.length >= 6);
    const firstMove = a.moves[0];
    assert.ok(firstMove && STYLE_MOVES[a.style].includes(firstMove));

    const rink = npcRival("roller-rink", 12345, "legend");
    const warm = npcRival("roller-rink", 12345, "warm");
    assert.ok(rink.name.length > 0);
    assert.ok(rink.targetPerf > warm.targetPerf);
  });
});

describe("npcBattleVerdict", () => {
  test("is deterministic, always has 7 voters, and favors the stronger performance", () => {
    const v1 = npcBattleVerdict(80, 50, 42);
    const v2 = npcBattleVerdict(80, 50, 42);
    assert.deepEqual(v1, v2);
    assert.equal(v1.voters, 7);
    assert.equal(v1.votesA + v1.votesB, 7);

    let totalA = 0;
    let totalB = 0;
    for (let s = 0; s < 100; s++) {
      const v = npcBattleVerdict(95, 25, s);
      totalA += v.votesA;
      totalB += v.votesB;
    }
    assert.ok(totalA > totalB);
  });
});

describe("battleScore and resolveWinner", () => {
  test("computes bounded 60/40 score and handles zero voters safely", () => {
    assert.equal(battleScore(0, 0, 0), 0);
    assert.equal(battleScore(100, 5, 5), 100);
    assert.equal(battleScore(100, 0, 0), 60);
    assert.equal(battleScore(50, 2, 4), 50);
    assert.equal(battleScore(140, 10, 5), 100);
    assert.equal(battleScore(-10, -2, 0), 0);
  });

  test("resolves winner by final score, breaking ties by performance", () => {
    assert.equal(resolveWinner(84, 76, 80, 75), "a");
    assert.equal(resolveWinner(70, 82, 70, 80), "b");
    assert.equal(resolveWinner(80, 80, 85, 72), "a");
    assert.equal(resolveWinner(80, 80, 68, 79), "b");
    assert.equal(resolveWinner(80, 80, 75, 75), "tie");
  });
});
