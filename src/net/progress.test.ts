// Server progress replies: valid bodies parse, and a reply with anything off
// (a negative XP, an unknown ladder or game, a malformed board) is refused.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseBoard,
  parseCourierClaim,
  parseProgress,
  parseProgressRev,
  parseScoreOutcome,
  parseVisitOutcome,
} from "./progress.ts";

const progress = {
  xp: { street: 10, fame: 20, hustle: 30 },
  title: "fame:0",
  dailyXpLeft: 4900,
};

test("a progress reply carries XP per ladder, the title and the daily headroom", () => {
  assert.deepEqual(parseProgress(progress), progress);
  assert.deepEqual(parseProgress({ ...progress, title: null }), {
    ...progress,
    title: null,
  });
  for (const bad of [
    null,
    {},
    { ...progress, xp: { street: 1, fame: 2 } },
    { ...progress, xp: { ...progress.xp, fame: -1 } },
    { ...progress, xp: { ...progress.xp, fame: 1.5 } },
    { ...progress, title: 3 },
    { ...progress, dailyXpLeft: -1 },
    { ...progress, dailyXpLeft: "x" },
    { ...progress, rev: -1 },
    { ...progress, rev: 1.5 },
    { ...progress, rev: "2" },
  ])
    assert.equal(parseProgress(bad), null, JSON.stringify(bad));
  assert.deepEqual(parseProgress({ ...progress, rev: 7 }), {
    ...progress,
    rev: 7,
  });
  assert.equal(parseProgressRev(0), 0);
  assert.equal(parseProgressRev("42"), 42);
  assert.equal(parseProgressRev("-1"), undefined);
  assert.equal(parseProgressRev("1.5"), undefined);
  assert.equal(parseProgressRev(null), undefined);
});

test("a score outcome adds the grade, ladder and what was paid", () => {
  const outcome = {
    ...progress,
    grade: "A",
    ladder: "fame",
    gained: 95,
    best: true,
    capped: false,
  };
  assert.deepEqual(parseScoreOutcome(outcome), outcome);
  for (const bad of [
    { ...outcome, grade: "Z" },
    { ...outcome, ladder: "nope" },
    { ...outcome, gained: -1 },
    { ...outcome, best: "yes" },
    { ...outcome, capped: undefined },
  ])
    assert.equal(parseScoreOutcome(bad), null, JSON.stringify(bad));
});

test("a visit outcome adds the ladder and what was paid", () => {
  const outcome = { ...progress, ladder: "street", gained: 30 };
  assert.deepEqual(parseVisitOutcome(outcome), outcome);
  // event nights and the crowd city events pay Fame, which must parse too
  const fame = { ...progress, ladder: "fame", gained: 50 };
  assert.deepEqual(parseVisitOutcome(fame), fame);
  assert.equal(parseVisitOutcome(progress), null);
  assert.equal(parseVisitOutcome({ ...outcome, ladder: "x" }), null);
});

test("a courier claim carries a valid id, drop index and expiry timestamp", () => {
  const claim = { id: "c_0123456789abcdef", drop: 1, endsAt: 150_000 };
  assert.deepEqual(parseCourierClaim(claim), claim);
  for (const bad of [
    null,
    {},
    { ...claim, id: "short" },
    { ...claim, id: "bad id!" },
    { ...claim, drop: -1 },
    { ...claim, drop: 999 },
    { ...claim, drop: 1.5 },
    { ...claim, endsAt: 0 },
    { ...claim, endsAt: -5 },
    { ...claim, endsAt: "150000" },
  ])
    assert.equal(parseCourierClaim(bad), null, JSON.stringify(bad));
});

test("a board has ranked entries and the caller's own line", () => {
  const board = {
    week: 2900,
    startsAt: 1,
    endsAt: 2,
    entries: [
      { rank: 1, name: "Ana", value: 190 },
      { rank: 2, name: "Bea", value: 150.5 },
    ],
    you: { rank: 2, value: 150.5 },
  };
  assert.deepEqual(parseBoard(board), board);
  assert.deepEqual(parseBoard({ ...board, you: null })?.you, null);
  for (const bad of [
    null,
    { ...board, entries: "x" },
    { ...board, entries: [{ rank: 0, name: "Ana", value: 1 }] },
    { ...board, entries: [{ rank: 1, name: "", value: 1 }] },
    { ...board, entries: [{ rank: 1, name: "Ana", value: NaN }] },
    { ...board, entries: Array.from({ length: 101 }, () => board.entries[0]) },
    { ...board, you: { rank: 1 } },
    { ...board, week: 1.5 },
  ])
    assert.equal(parseBoard(bad), null, JSON.stringify(bad));
});

test("account achievement receipts are validated in progress replies", () => {
  assert.deepEqual(
    parseProgress({ ...progress, achievementClaims: ["first-game"] }),
    { ...progress, achievementClaims: ["first-game"] },
  );
  assert.equal(
    parseProgress({ ...progress, achievementClaims: ["unknown"] }),
    null,
  );
  assert.equal(
    parseProgress({ ...progress, achievementClaims: "first-game" }),
    null,
  );
  assert.equal(
    parseProgress({
      ...progress,
      achievementClaims: ["first-game", "first-game"],
    }),
    null,
  );
});
