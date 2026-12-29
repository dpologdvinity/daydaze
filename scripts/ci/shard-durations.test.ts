// Tests for the pure parts of scripts/ci/shard-durations.ts: medians over
// several runs and parsing durations out of a Playwright list-reporter log.
import assert from "node:assert/strict";
import { test } from "node:test";
import { median, medianDurations, parseListLog } from "./shard-durations.ts";

test("median takes the middle value, or the mean of the middle two", () => {
  assert.equal(median([5]), 5);
  assert.equal(median([9, 1, 5]), 5);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});

test("medianDurations takes each title's median across the runs that have it", () => {
  const runs = [
    new Map([
      ["a", 100],
      ["b", 10],
    ]),
    new Map([["a", 300]]),
    new Map([
      ["a", 200],
      ["gone", 5],
    ]),
  ];
  // "gone" is not a current test and "none" has no data: both are left out
  const table = medianDurations(runs, new Set(["a", "b", "none"]));
  assert.deepEqual(table, { a: 200, b: 10 });
});

test("medianDurations rounds to whole milliseconds", () => {
  const runs = [new Map([["a", 1]]), new Map([["a", 2]])];
  assert.deepEqual(medianDurations(runs, new Set(["a"])), { a: 2 });
});

test("parseListLog reads passed tests in every unit, through colors and timestamps", () => {
  const log = [
    "shard\tRun tests\t2026-12-29T15:52:24.1Z   ✓  1 [chromium] › e2e/online.spec.ts:87:1 › two players meet (4.1m)",
    "shard\tRun tests\t2026-12-29T15:52:25.1Z \u001b[32m  ✓\u001b[39m  2 [chromium] › e2e/online.spec.ts:431:1 › a guest signs up (27.3s)",
    "  ✓  3 [chromium] › e2e/online.spec.ts:576:1 › boxing (850ms)",
    "  ✘  4 [chromium] › e2e/online.spec.ts:600:1 › failed one (5.0m)",
    "  ✓  5 [chromium] › e2e/online.spec.ts:700:1 › title with (parens) inside (1.5m)",
    "  3 passed (13.7m)",
  ].join("\n");
  const durations = parseListLog(log);
  assert.equal(durations.get("two players meet"), 4.1 * 60_000);
  assert.equal(durations.get("a guest signs up"), 27_300);
  assert.equal(durations.get("boxing"), 850);
  assert.equal(durations.get("title with (parens) inside"), 90_000);
  assert.equal(durations.has("failed one"), false);
  assert.equal(durations.size, 4);
});

test("parseListLog keeps the slowest of a title seen twice", () => {
  const log =
    "  ✓  1 [chromium] › a.spec.ts:1:1 › same (1.0m)\n  ✓  1 [chromium] › a.spec.ts:1:1 › same (2.0m)\n";
  assert.equal(parseListLog(log).get("same"), 120_000);
});
