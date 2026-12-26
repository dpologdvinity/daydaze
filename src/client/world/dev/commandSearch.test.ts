// Unit tests for dev panel command palette fuzzy scoring and search ranking.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fuzzyScore, searchCommands } from "./commandSearch.ts";

test("fuzzyScore ranks exact > prefix > substring > subsequence > no match", () => {
  const exact = fuzzyScore("city", "city");
  const prefix = fuzzyScore("city", "city-hall");
  const boundary = fuzzyScore("hall", "city-hall");
  const inner = fuzzyScore("all", "city-hall");
  const subsequence = fuzzyScore("chl", "city-hall");
  const miss = fuzzyScore("zzz", "city-hall");

  assert.ok(exact > prefix);
  assert.ok(prefix > boundary);
  assert.ok(boundary > inner);
  assert.ok(inner > subsequence);
  assert.ok(subsequence >= 0);
  assert.equal(miss, -1);
});

test("fuzzyScore treats empty query as neutral match", () => {
  assert.equal(fuzzyScore("", "anything"), 0);
  assert.equal(fuzzyScore("   ", "anything"), 0);
});

test("searchCommands filters by label, kind, and keywords and respects limit", () => {
  const items = [
    { id: "1", kind: "room", label: "city", keywords: "street outdoor" },
    { id: "2", kind: "room", label: "cafe", keywords: "coffee espresso" },
    { id: "3", kind: "action", label: "Screenshot PNG", keywords: "capture" },
    { id: "4", kind: "tab", label: "Audio tab", keywords: "sound mixer sfx" },
    { id: "5", kind: "game", label: "trivia", keywords: "quiz minigame" },
  ];

  assert.equal(searchCommands(items, "", 2).length, 2);
  assert.deepEqual(
    searchCommands(items, "espresso").map((i) => i.id),
    ["2"],
  );
  assert.deepEqual(
    searchCommands(items, "room").map((i) => i.id),
    ["1", "2"],
  );
  assert.deepEqual(
    searchCommands(items, "sfx").map((i) => i.id),
    ["4"],
  );
  assert.deepEqual(searchCommands(items, "nonexistent-xyz"), []);
});

test("searchCommands prefers exact label match over keyword match", () => {
  const items = [
    { id: "kw", kind: "action", label: "Open jump", keywords: "audio" },
    { id: "exact", kind: "tab", label: "audio" },
  ];
  assert.deepEqual(
    searchCommands(items, "audio").map((i) => i.id),
    ["exact", "kw"],
  );
});
