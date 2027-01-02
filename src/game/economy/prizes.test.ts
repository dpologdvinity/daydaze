// Prizes: scores grade S to C per game, mini golf counts lower as better, first
// scores and new bests pay a bonus, and stored bests keep known games only.
import assert from "node:assert/strict";
import test from "node:test";
import {
  BEST_BONUS,
  beats,
  cleanBests,
  gradeFor,
  keepBest,
  PRIZE_GAMES,
  PRIZE_TABLES,
  prizeFor,
  rescale,
} from "./prizes.ts";

test("scores grade S to C against each game's bars", () => {
  assert.equal(gradeFor("penalties", 5), "S");
  assert.equal(gradeFor("penalties", 4), "A");
  assert.equal(gradeFor("penalties", 3), "B");
  assert.equal(gradeFor("penalties", 0), "C");
  assert.equal(gradeFor("gymnastics", 11.2), "S");
  assert.equal(gradeFor("gymnastics", 8.5), "C");
});

test("mini golf grades, bests, and score formatting count lower as better", () => {
  assert.equal(gradeFor("mini-golf", -3), "S");
  assert.equal(gradeFor("mini-golf", 0), "A");
  assert.equal(gradeFor("mini-golf", 2), "B");
  assert.equal(gradeFor("mini-golf", 6), "C");
  assert.equal(beats("mini-golf", -1, 0), true);
  assert.equal(beats("mini-golf", 0, 0), false);
  assert.equal(beats("mini-golf", 1, 0), false);
  assert.equal(PRIZE_TABLES["mini-golf"].format(0), "level par");
  assert.equal(PRIZE_TABLES["mini-golf"].format(-2), "2 under");
  assert.equal(PRIZE_TABLES["mini-golf"].format(3), "3 over");
  assert.equal(PRIZE_TABLES["speed-slide"].format(95), "9.5 s");
});

test("every game's bars run from S down to B", () => {
  for (const game of PRIZE_GAMES) {
    const { grades, lower } = PRIZE_TABLES[game];
    const [s, a, b] = lower ? grades.map((g) => -g) : grades;
    assert.ok(s >= a && a >= b, game);
  }
});

test("a first score and a new best pay the bonus; a worse one doesn't", () => {
  const first = prizeFor("hoops", 10);
  assert.equal(first.best, true);
  assert.equal(first.coins, 12 + BEST_BONUS);
  const worse = prizeFor("hoops", 8, 10);
  assert.deepEqual([worse.best, worse.coins], [false, 12]);
  assert.equal(prizeFor("hoops", 10, 10).best, false);
});

test("bests from storage keep only known games with finite in-bounds scores", () => {
  assert.deepEqual(
    cleanBests({
      hoops: 14,
      skate: "lots",
      moon: 3,
      bowling: Infinity,
      pottery: 1e7,
      tennis: -1e7,
      fishing: 9_999_999,
    }),
    { hoops: 14, fishing: 9_999_999 },
  );
  assert.deepEqual(cleanBests(null), {});
  assert.deepEqual(cleanBests([1, 2]), {});
});

test("races grade on finishing place, lower is better", () => {
  for (const game of ["speedway", "jet-ski"] as const) {
    assert.equal(gradeFor(game, 1), "S");
    assert.equal(gradeFor(game, 2), "A");
    assert.equal(gradeFor(game, 3), "B");
    assert.equal(gradeFor(game, 6), "C");
    assert.equal(beats(game, 1, 2), true);
  }
  assert.equal(PRIZE_TABLES.speedway.format(1), "1st place");
  assert.equal(PRIZE_TABLES["jet-ski"].format(3), "3rd place");
  assert.equal(PRIZE_TABLES.speedway.format(4), "4th place");
});

test("every prize game formats a score as non-empty text", () => {
  for (const game of PRIZE_GAMES) {
    const text = PRIZE_TABLES[game].format(PRIZE_TABLES[game].grades[1]);
    assert.equal(typeof text, "string", game);
    assert.ok(text.length > 0, game);
  }
  assert.equal(PRIZE_TABLES.trivia.format(8), "8 right");
  assert.equal(PRIZE_TABLES["pool-volleyball"].format(6), "6 points to 7");
  assert.equal(PRIZE_TABLES.volleyball.format(5), "5 points to 7");
  assert.equal(PRIZE_TABLES.gymnastics.format(10.5), "10.500");
  assert.equal(PRIZE_TABLES["dance-off"].format(20), "20 s on the floor");
  assert.equal(PRIZE_TABLES.fishing.format(15), "15 kg");
  assert.equal(PRIZE_TABLES.tennis.format(6), "6 of 7 points");
  assert.equal(PRIZE_TABLES["siren-song"].format(7), "7 rounds");
  assert.equal(PRIZE_TABLES["ice-show"].format(10), "10.000");
  assert.equal(PRIZE_TABLES["seal-show"].format(10), "10.000");
  assert.equal(PRIZE_TABLES.runway.format(10), "10.000");
  assert.equal(PRIZE_TABLES["fit-check"].format(70), "70");
  assert.equal(PRIZE_TABLES["dance-battle"].format(70), "70");
  assert.equal(PRIZE_TABLES["dance-duet"].format(70), "70");
  assert.equal(PRIZE_TABLES["reef-dive"].format(8), "8 sightings");
});

test("bumper cars, the Midway booths and the arcade cabinets have prizes", () => {
  for (const game of [
    "bumper-cars",
    "midway-whack",
    "midway-gallery",
    "midway-squirt",
    "midway-rings",
    "gem-glam",
    "star-siege",
    "trivia",
    "game-show",
    "cook-off",
    "volleyball",
    "range-pistol",
    "range-rifle",
    "cliff-dive",
    "speed-slide",
    "pool-volleyball",
    "water-guns",
    "karaoke",
    "haunted",
    "reef-dive",
  ] as const)
    assert.ok(PRIZE_GAMES.includes(game), game);
});

test("Clay Day uses the prize and personal-best tables", () => {
  assert.ok(PRIZE_GAMES.includes("pottery"));
  assert.equal(PRIZE_TABLES.pottery.room, "pottery");
  assert.equal(gradeFor("pottery", 95), "S");
  assert.equal(prizeFor("pottery", 80, 70).best, true);
});

test("fit-check grades S at 85, A at 70, B at 55 and C below", () => {
  assert.ok(PRIZE_GAMES.includes("fit-check"));
  assert.equal(PRIZE_TABLES["fit-check"].label, "Fit check");
  assert.equal(PRIZE_TABLES["fit-check"].room, "catwalk");
  assert.equal(gradeFor("fit-check", 85), "S");
  assert.equal(gradeFor("fit-check", 70), "A");
  assert.equal(gradeFor("fit-check", 55), "B");
  assert.equal(gradeFor("fit-check", 54), "C");
});

test("dance-battle and dance-duet grade S at 85, A at 70, B at 55 and C below", () => {
  for (const [id, label] of [
    ["dance-battle", "Dance battle"],
    ["dance-duet", "Dance duet"],
  ] as const) {
    assert.ok(PRIZE_GAMES.includes(id));
    assert.equal(PRIZE_TABLES[id].label, label);
    assert.equal(PRIZE_TABLES[id].room, "pulse");
    assert.equal(gradeFor(id, 85), "S");
    assert.equal(gradeFor(id, 70), "A");
    assert.equal(gradeFor(id, 55), "B");
    assert.equal(gradeFor(id, 54), "C");
  }
});

test("rescale maps one set of bars onto another and keeps every grade", () => {
  const easy = [220, 160, 90] as const;
  const medium = [300, 220, 130] as const;
  assert.equal(rescale(220, easy, medium), 300);
  assert.equal(rescale(160, easy, medium), 220);
  assert.equal(rescale(90, easy, medium), 130);
  assert.equal(rescale(0, easy, medium), 0);
  assert.equal(rescale(190, easy, medium), 260);
  assert.equal(rescale(440, easy, medium), 600);
  for (let score = 0; score <= 500; score++)
    assert.equal(
      gradeFor("midway-whack", rescale(score, easy, medium)),
      score >= 220 ? "S" : score >= 160 ? "A" : score >= 90 ? "B" : "C",
    );
});

test("keepBest keeps the higher rank, then the earlier round on a tie", () => {
  const rank = (r: { score: number; tips: number }) => [r.score, r.tips];
  const a = { score: 5, tips: 1 };
  assert.equal(keepBest(null, a, rank), a);
  const higher = { score: 6, tips: 0 };
  assert.equal(keepBest(a, higher, rank), higher);
  assert.equal(keepBest(higher, a, rank), higher);
  const tiebreak = { score: 6, tips: 3 };
  assert.equal(keepBest(higher, tiebreak, rank), tiebreak);
  assert.equal(keepBest(tiebreak, { ...tiebreak }, rank), tiebreak);
});
