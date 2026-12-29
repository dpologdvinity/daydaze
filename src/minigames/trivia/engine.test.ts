// The trivia engine: a bank of distinct questions with four answers each, a game
// deals ten, and answering all right is an S.
import assert from "node:assert/strict";
import test from "node:test";
import { gradeFor } from "../../game/economy/prizes.ts";
import {
  answer,
  correct,
  current,
  grade,
  isFinal,
  newGame,
  points,
  over,
  ROUND,
} from "./engine.ts";
import { QUESTIONS } from "./questions.ts";

test("the bank has enough distinct questions, each with four distinct answers", () => {
  assert.ok(QUESTIONS.length >= ROUND * 3);
  assert.equal(new Set(QUESTIONS.map((q) => q.q)).size, QUESTIONS.length);
  for (const q of QUESTIONS) assert.equal(new Set(q.answers).size, 4, q.q);
});

test("a game deals ten different questions with the right answer marked", () => {
  const g = newGame(42);
  assert.equal(g.cards.length, ROUND);
  assert.equal(new Set(g.cards.map((c) => c.q)).size, ROUND);
  for (const c of g.cards) {
    const source = QUESTIONS.find((q) => q.q === c.q);
    assert.ok(source);
    assert.equal(c.answers[c.right], source.answers[0]);
  }
  assert.deepEqual(newGame(42), g);
  assert.notDeepEqual(newGame(43).cards, g.cards);
});

test("the right answer isn't always in the same place", () => {
  const spots = new Set(newGame(7).cards.map((c) => c.right));
  assert.ok(spots.size > 1);
});

test("answering every question right is an S; the game ends after ten", () => {
  let g = newGame(5);
  while (!over(g)) {
    const c = current(g);
    assert.ok(c);
    g = answer(g, c.right);
  }
  assert.equal(correct(g), ROUND);
  assert.equal(grade(correct(g)), "S");
  assert.equal(answer(g, 0), g);
  let wrong = newGame(5);
  while (!over(wrong)) wrong = answer(wrong, -1);
  assert.equal(correct(wrong), 0);
  assert.equal(grade(0), "C");
});

test("a themed game deals only that theme's questions", () => {
  for (const theme of ["music", "screens", "tech"] as const) {
    const g = newGame(11, theme);
    assert.equal(g.cards.length, ROUND);
    for (const c of g.cards)
      assert.equal(QUESTIONS.find((q) => q.q === c.q)?.theme, theme);
  }
});

test("the tenth question is the final and counts double", () => {
  assert.equal(isFinal(ROUND - 1), true);
  assert.equal(isFinal(0), false);
  const play = (rightAt: (i: number) => boolean) => {
    let g = newGame(9);
    while (!over(g)) {
      const c = current(g);
      assert.ok(c);
      g = answer(g, rightAt(g.picks.length) ? c.right : -1);
    }
    return g;
  };
  assert.equal(points(play(() => true)), ROUND + 1);
  assert.equal(points(play((i) => i === ROUND - 1)), 2);
  assert.equal(points(play((i) => i === 0)), 1);
  assert.equal(points(play(() => false)), 0);
  // payout still counts answers, not points
  assert.equal(correct(play(() => true)), ROUND);
});

test("the cabinet's grade is the one the prize desk gives the same score", () => {
  for (let right = 0; right <= 10; right++)
    assert.equal(grade(right), gradeFor("trivia", right));
});
