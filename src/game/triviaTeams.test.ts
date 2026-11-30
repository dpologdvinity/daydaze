// Trivia night's teams and board: stable teams, best-round-counts scoring,
// team standings, and a relay codec that refuses anything malformed.
import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_POINTS,
  TEAMS,
  drop,
  keep,
  encodeTrivia,
  parseTrivia,
  record,
  standings,
  teamOf,
  type Board,
} from "./triviaTeams.ts";

const ids = Array.from({ length: 200 }, (_, i) => `player-${i}`);

test("a player's team is stable and every team gets players", () => {
  assert.equal(teamOf("abc").id, teamOf("abc").id);
  assert.equal(new Set(ids.map((id) => teamOf(id).id)).size, TEAMS.length);
});

test("the board keeps each player's best round", () => {
  let b: Board = new Map();
  b = record(b, { id: "a", name: "Ann", points: 6 });
  b = record(b, { id: "a", name: "Ann", points: 4 });
  assert.equal(b.get("a")?.points, 6);
  b = record(b, { id: "a", name: "Ann", points: 9 });
  assert.equal(b.get("a")?.points, 9);
});

test("record never changes the board it was given", () => {
  const b: Board = new Map();
  record(b, { id: "a", name: "Ann", points: 3 });
  assert.equal(b.size, 0);
});

test("a player who leaves drops off the board, so late joiners see the same one", () => {
  const board = record(record(new Map(), { id: "a", name: "Ana", points: 4 }), {
    id: "b",
    name: "Bo",
    points: 6,
  });
  const after = drop(board, "a");
  assert.deepEqual([...after.keys()], ["b"]);
  assert.equal(board.size, 2, "the given board is unchanged");
  assert.equal(
    drop(after, "nobody"),
    after,
    "an unknown id returns the same board",
  );
});

test("keep filters the board and returns the same board when nothing goes", () => {
  const board = record(record(new Map(), { id: "a", name: "Ana", points: 4 }), {
    id: "b",
    name: "Bo",
    points: 6,
  });
  assert.deepEqual([...keep(board, (id) => id !== "b").keys()], ["a"]);
  assert.equal(
    keep(board, () => true),
    board,
  );
  assert.equal(board.size, 2, "the given board is unchanged");
});

test("team standings add up players' bests, best team first", () => {
  const onTeam = (team: string, n: number) =>
    ids.filter((id) => teamOf(id).id === team)[n] ?? "missing";
  let b: Board = new Map();
  b = record(b, { id: onTeam("pixel", 0), name: "Pia", points: 8 });
  b = record(b, { id: onTeam("pixel", 1), name: "Pat", points: 5 });
  b = record(b, { id: onTeam("flip", 0), name: "Fay", points: 10 });
  const rows = standings(b);
  assert.equal(rows.length, TEAMS.length);
  assert.deepEqual(
    rows.map((r) => [r.team.id, r.total, r.players]),
    [
      ["pixel", 13, 2],
      ["flip", 10, 1],
      ["dialup", 0, 0],
      ["mixtape", 0, 0],
    ],
  );
  assert.equal(rows[0]?.star?.name, "Pia");
  assert.equal(rows[2]?.star, null);
});

test("an empty board lists every team at zero in team order", () => {
  assert.deepEqual(
    standings(new Map()).map((r) => r.team.id),
    TEAMS.map((t) => t.id),
  );
});

test("the relay codec round-trips and refuses bad data", () => {
  assert.deepEqual(parseTrivia(encodeTrivia({ k: "tv-score", points: 7 })), {
    k: "tv-score",
    points: 7,
  });
  assert.deepEqual(parseTrivia(encodeTrivia({ k: "tv-hi" })), { k: "tv-hi" });
  for (const bad of [
    "",
    "nope",
    "[]",
    "null",
    '{"k":"tv-score"}',
    `{"k":"tv-score","points":${MAX_POINTS + 1}}`,
    '{"k":"tv-score","points":-1}',
    '{"k":"tv-score","points":2.5}',
    '{"k":"tv-score","points":"9"}',
    '{"k":"other"}',
    "x".repeat(500),
  ])
    assert.equal(parseTrivia(bad), null, bad);
});
