// Buzzer & Wheel: the stakes, the lockout penalty, the wheel's wedges (exact,
// by wedge index) and a seeded show that always deals the same eight rounds.
import assert from "node:assert/strict";
import test from "node:test";
import {
  FREE_SPIN_CONSOLATION,
  ROUNDS,
  WEDGES,
  current,
  newShow,
  over,
  penaltyFor,
  playRound,
  settleWheel,
  spin,
  stakeFor,
  sweepPath,
  total,
  wedgeLabel,
} from "./gameShow.ts";
import { gradeFor } from "../economy/prizes.ts";
import { CLUES, CLUE_CATEGORIES } from "./gameShowClues.ts";
import { must } from "../core/typed.ts";

const wedge = (kind: string, value?: number) =>
  WEDGES.findIndex(
    (w) =>
      w.kind === kind &&
      (value === undefined || ("value" in w && w.value === value)),
  );

test("the clue bank has exactly thirty-five handwritten prompts across the categories", () => {
  assert.equal(CLUES.length, 35);
  for (const c of CLUE_CATEGORIES)
    assert.ok(CLUES.filter((k) => k.category === c).length >= 5, c);
  assert.equal(new Set(CLUES.map((c) => c.clues[0])).size, CLUES.length);
  for (const c of CLUES) {
    assert.equal(new Set(c.answers).size, 4, c.clues[0]);
    for (const line of [...c.clues, ...c.answers])
      assert.ok(line.trim().length > 0);
  }
});

test("earlier buzzes pay more and a wrong buzz costs half the stake", () => {
  assert.deepEqual([1, 2, 3].map(stakeFor), [300, 200, 100]);
  assert.deepEqual([1, 2, 3].map(penaltyFor), [150, 100, 50]);
});

test("every wedge kind is on the wheel", () => {
  for (const k of ["cash", "double", "bankrupt", "free-spin", "bonus"])
    assert.ok(
      WEDGES.some((w) => w.kind === k),
      k,
    );
});

test("wedges change the round's points exactly", () => {
  assert.equal(settleWheel(200, [wedge("cash", 150)]).score, 350);
  assert.equal(settleWheel(200, [wedge("bonus")]).score, 450);
  assert.equal(settleWheel(300, [wedge("double")]).score, 600);
  assert.equal(settleWheel(300, [wedge("bankrupt")]).score, 0);
});

test("a free spin spins again; a second free spin pays a small consolation", () => {
  const free = wedge("free-spin");
  assert.equal(settleWheel(100, [free, wedge("double")]).score, 200);
  assert.equal(
    settleWheel(100, [free, free]).score,
    100 + FREE_SPIN_CONSOLATION,
  );
  assert.deepEqual(settleWheel(100, [free, wedge("double")]).wedges.length, 2);
  // the second spin is only taken when the first was a free spin
  assert.equal(settleWheel(100, [wedge("double"), free]).wedges.length, 1);
});

test("spin is deterministic, in range and reaches every wedge", () => {
  const seen = new Set<number>();
  for (let seed = 1; seed < 400; seed++) {
    const a = spin(seed, 3, 0);
    assert.equal(a, spin(seed, 3, 0));
    assert.ok(a >= 0 && a < WEDGES.length);
    seen.add(a);
  }
  assert.equal(seen.size, WEDGES.length);
});

test("a seed deals the same eight rounds, with the right answer somewhere in four", () => {
  const a = newShow(7);
  assert.deepEqual(a, newShow(7));
  assert.notDeepEqual(a.cards, newShow(8).cards);
  assert.equal(a.cards.length, ROUNDS);
  assert.equal(new Set(a.cards.map((c) => c.clues[0])).size, ROUNDS);
  for (const card of a.cards) {
    assert.equal(card.answers.length, 4);
    assert.ok(card.right >= 0 && card.right < 4);
  }
});

test("a right buzz keeps its stake and spins; a wrong one is locked out; no buzz scores zero", () => {
  let show = newShow(11);
  const card0 = must(current(show));
  const wrong = (card0.right + 1) % 4;
  show = playRound(show, { at: 2, pick: wrong });
  assert.equal(show.results[0]?.score, -100);
  assert.equal(show.results[0]?.wedges.length, 0);
  show = playRound(show, null);
  assert.equal(show.results[1]?.score, 0);
  const card2 = must(current(show));
  show = playRound(show, { at: 1, pick: card2.right });
  const r = must(show.results[2]);
  assert.equal(r.right, true);
  assert.equal(r.stake, 300);
  const wedges = r.wedges;
  assert.equal(wedges[0], spin(11, 2, 0));
  assert.equal(
    r.score,
    settleWheel(300, [wedges[0] ?? 0, spin(11, 2, 1)]).score,
  );
});

test("a finished show stops taking rounds, and the total never goes below zero", () => {
  let show = newShow(3);
  for (let i = 0; i < ROUNDS; i++) {
    const card = must(current(show));
    show = playRound(show, { at: 1, pick: (card.right + 1) % 4 });
  }
  assert.equal(over(show), true);
  assert.equal(total(show), 0);
  assert.equal(show.results.length, ROUNDS);
  assert.equal(playRound(show, null), show);
});

test("a flawless early-buzz show can top two thousand points", () => {
  let show = newShow(5);
  for (let i = 0; i < ROUNDS; i++)
    show = playRound(show, { at: 1, pick: must(current(show)).right });
  assert.ok(total(show) >= 2000, `${total(show)}`);
});

test("every wedge has its own readable face", () => {
  const faces = WEDGES.map(wedgeLabel);
  assert.equal(new Set(faces).size, WEDGES.length);
  assert.ok(faces.includes("+150") && faces.includes("Bankrupt"));
});

test("the wheel's sweep laps once and stops on each landing, in order", () => {
  const path = sweepPath([3], 0);
  assert.equal(path.length, WEDGES.length + 3);
  assert.equal(path.at(-1), 3);
  // a landing on the wedge it starts from still takes a full lap
  assert.equal(sweepPath([0], 0).length, WEDGES.length);
  // a free spin sweeps to the first landing, then on to the second
  const free = wedge("free-spin");
  const two = sweepPath([free, 2], 0);
  assert.equal(two[WEDGES.length + free - 1], free);
  assert.equal(two.at(-1), 2);
});

test("a show's total pays through the prize table", () => {
  assert.equal(gradeFor("game-show", 2400), "S");
  assert.equal(gradeFor("game-show", 1600), "A");
  assert.equal(gradeFor("game-show", 800), "B");
  assert.equal(gradeFor("game-show", 799), "C");
});

test("a loss before any points does not dig a hole the next win must fill", () => {
  const show = newShow(1);
  const round = (score: number) => ({
    buzzedAt: 1,
    right: score > 0,
    stake: 0,
    wedges: [],
    score,
  });
  // -150 with nothing banked stays at 0, so +300 totals 300 (not 150)
  assert.equal(total({ ...show, results: [round(-150), round(300)] }), 300);
  // a loss after points banked still costs them
  assert.equal(total({ ...show, results: [round(300), round(-150)] }), 150);
  assert.equal(
    total({ ...show, results: [round(100), round(-150), round(200)] }),
    200,
  );
});
