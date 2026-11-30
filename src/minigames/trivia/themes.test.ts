// Trivia themes: each theme has enough questions for a round with room to
// vary, and the week's theme is steady through a night and rotates weekly.
import assert from "node:assert/strict";
import test from "node:test";
import { ROUND } from "./engine.ts";
import { QUESTIONS } from "./questions.ts";
import { THEMES, themeOfWeek } from "./themes.ts";

test("every theme can deal a round and still vary", () => {
  for (const t of THEMES)
    assert.ok(
      QUESTIONS.filter((q) => q.theme === t.id).length >= ROUND + 2,
      t.id,
    );
});

// Tuesday 2026-11-17 23:30 UTC, trivia night's start; Wednesday 04:30 UTC is its end
const NIGHT_START = Date.parse("2026-11-17T23:30:00Z");
const NIGHT_END = Date.parse("2026-11-18T04:30:00Z");

test("a night keeps one theme from start to end", () => {
  assert.equal(themeOfWeek(NIGHT_START).id, themeOfWeek(NIGHT_END).id);
});

test("the theme changes every week and cycles through all of them", () => {
  const week = 7 * 24 * 3_600_000;
  const seen = [0, 1, 2].map((w) => themeOfWeek(NIGHT_START + w * week).id);
  assert.equal(new Set(seen).size, THEMES.length);
  assert.equal(themeOfWeek(NIGHT_START + 3 * week).id, seen[0]);
});
