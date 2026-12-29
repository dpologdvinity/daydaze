// The Midnight Horn's set-times board: no drink minimum for 13+ players.
import assert from "node:assert/strict";
import test from "node:test";
import { setsBoard } from "./jazzClub.ts";

test("the teen board has no drink minimum", () => {
  const { lines } = setsBoard("teen");
  assert.doesNotMatch(lines.join("\n"), /drink/i);
  assert.equal(lines.length, 5);
});

test("the adult board keeps the 2 drink minimum", () => {
  assert.match(setsBoard("adult").lines.join("\n"), /2 drink min/);
});
