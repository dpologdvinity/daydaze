// City news summarizes real weekly standings without inventing winners.
import { test } from "node:test";
import assert from "node:assert/strict";
import { boardHeadline } from "./news.ts";

test("race news reports the current weekly leader and handles an empty board", () => {
  assert.equal(boardHeadline("Speedway", []), null);
  assert.equal(
    boardHeadline("Speedway", [{ rank: 1, name: "Kai" }]),
    "Kai leads this week's Speedway board.",
  );
});

test("a board headline names the activity and its leader", () => {
  assert.equal(
    boardHeadline("Bowling", [
      { rank: 2, name: "Ari" },
      { rank: 1, name: "Kai" },
    ]),
    "Kai leads this week's Bowling board.",
  );
});
