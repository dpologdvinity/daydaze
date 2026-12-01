// Tests for the merge train's pure planning: grouping, tick plan, bisecting a
// red group and resetting stale successes.

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Footprint } from "./interact.ts";
import {
  MAX_GROUP,
  maxIndependentSet,
  planTick,
  resolveGroup,
  staleSuccesses,
  type Candidate,
} from "./plan.ts";

const fp = (files: string[], tests: string[] = []): Footprint => ({
  files: new Set(files),
  game: files.length > 0,
  tests: new Set(tests),
});
const EMPTY = fp([]);

/** Conflict function from an edge list. */
const edges =
  (list: [number, number][]) =>
  (a: number, b: number): boolean =>
    list.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

test("maxIndependentSet: picks the largest set", () => {
  assert.deepEqual(
    maxIndependentSet(
      [1, 2, 3],
      edges([
        [1, 2],
        [2, 3],
      ]),
    ),
    [1, 3],
  );
});

test("maxIndependentSet: prefers older on a tie", () => {
  assert.deepEqual(maxIndependentSet([1, 2], edges([[1, 2]])), [1]);
});

test("maxIndependentSet: greedy past 20 stays independent", () => {
  const items = Array.from({ length: 30 }, (_, i) => i);
  const conflict = (a: number, b: number): boolean => (a + b) % 3 === 0;
  const set = maxIndependentSet(items, conflict);
  assert.ok(set.length > 0);
  for (const a of set)
    for (const b of set) if (a !== b) assert.ok(!conflict(a, b));
  assert.deepEqual(
    set,
    [...set].sort((a, b) => a - b),
  );
});

const candidate = (
  number: number,
  own: Footprint,
  delta: Footprint = EMPTY,
): Candidate => ({
  number,
  headSha: `sha${number}`,
  readyAt: `2026-12-01T00:${String(number).padStart(2, "0")}:00Z`,
  own,
  delta,
});

test("planTick: the spec example", () => {
  // A..D are disjoint; E shares a file with A and tests with F; F is fresh.
  const candidates = [
    candidate(1, fp(["a"], ["ta"])),
    candidate(2, fp(["b"], ["tb"])),
    candidate(3, fp(["c"], ["tc"])),
    candidate(4, fp(["d"], ["td"])),
    candidate(5, fp(["a", "e"], ["hud"])),
    candidate(6, fp(["f"], ["hud"])),
  ];
  assert.deepEqual(planTick(candidates, false), {
    group: [1, 2, 3, 4, 6],
    updates: [],
  });
});

test("planTick: stale PRs update only when nothing is in flight", () => {
  const stale = [
    candidate(1, fp(["a"], ["t"]), fp(["a"])),
    candidate(2, fp(["b"], ["u"]), fp(["b"])),
    candidate(3, fp(["a"], ["t"]), fp(["a"])),
  ];
  assert.deepEqual(planTick(stale, false), { group: [], updates: [1, 2] });
  assert.deepEqual(planTick(stale, true), { group: [], updates: [] });
  // A fresh group suppresses updates.
  const mixed = [...stale, candidate(4, fp(["z"]))];
  assert.deepEqual(planTick(mixed, false), { group: [4], updates: [] });
});

test("planTick: a PR with no tested base is stale even with an empty delta", () => {
  const untested: Candidate = { ...candidate(1, fp(["a"])), untested: true };
  assert.deepEqual(planTick([untested], false), { group: [], updates: [1] });
  // fresh PRs still go first
  assert.deepEqual(planTick([untested, candidate(2, fp(["b"]))], false), {
    group: [2],
    updates: [],
  });
});

test("planTick: a group is capped at MAX_GROUP, oldest first", () => {
  assert.equal(MAX_GROUP, 8);
  // 12 disjoint PRs: the oldest 8 form the group, in age order
  const many = Array.from({ length: 12 }, (_, i) =>
    candidate(i + 1, fp([`f${i}`], [`t${i}`])),
  );
  assert.deepEqual(planTick(many, false).group, [1, 2, 3, 4, 5, 6, 7, 8]);
  // the cap truncates the max independent set; it does not pick a smaller one
  const conflicting = [
    candidate(1, fp(["x"], ["tx"])),
    candidate(2, fp(["x"], ["tx"])),
    ...Array.from({ length: 9 }, (_, i) =>
      candidate(i + 3, fp([`g${i}`], [`u${i}`])),
    ),
  ];
  // 1 and 2 conflict: the set is 1 plus the nine others, cut to the oldest 8
  assert.deepEqual(
    planTick(conflicting, false).group,
    [1, 3, 4, 5, 6, 7, 8, 9],
  );
});

test("planTick: empty", () => {
  assert.deepEqual(planTick([], false), { group: [], updates: [] });
});

/** A check that passes iff the set contains none of `bad`, recording its calls. */
const recorder = (ok: (prs: readonly number[]) => boolean) => {
  const calls: number[][] = [];
  const check = async (prs: readonly number[]): Promise<boolean> => {
    calls.push([...prs]);
    return ok(prs);
  };
  return { calls, check };
};

test("resolveGroup: green lands all", async () => {
  const { calls, check } = recorder(() => true);
  assert.deepEqual(await resolveGroup([1, 2, 3, 4], check), {
    land: [1, 2, 3, 4],
    fail: [],
  });
  assert.deepEqual(calls, [[1, 2, 3, 4]]);
});

test("resolveGroup: one bad PR in 4 fails it and lands the older green half", async () => {
  const { calls, check } = recorder((p) => !p.includes(3));
  assert.deepEqual(await resolveGroup([1, 2, 3, 4], check), {
    land: [1, 2],
    fail: [],
  });
  assert.deepEqual(calls, [
    [1, 2, 3, 4],
    [1, 2],
  ]);
  // Bad PR is the oldest: it fails, its green partner lands alone.
  const r = recorder((p) => !p.includes(1));
  assert.deepEqual(await resolveGroup([1, 2, 3, 4], r.check), {
    land: [2],
    fail: [1],
  });
  assert.deepEqual(r.calls, [[1, 2, 3, 4], [1, 2], [1], [2]]);
});

test("resolveGroup: halves pass alone but not together lands only the older half", async () => {
  const { calls, check } = recorder((p) => !(p.includes(1) && p.includes(3)));
  assert.deepEqual(await resolveGroup([1, 2, 3, 4], check), {
    land: [1, 2],
    fail: [],
  });
  assert.deepEqual(calls, [
    [1, 2, 3, 4],
    [1, 2],
  ]);
});

test("staleSuccesses: resets a success whose main moved on", () => {
  const successes = [
    { number: 1, checkedMain: "m1", group: [1, 2] },
    { number: 3, checkedMain: "m2", group: [3] },
  ];
  const since = (sha: string): number[] => (sha === "m1" ? [7] : []);
  assert.deepEqual(staleSuccesses(successes, since), [1]);
  // A non-PR commit on main counts too.
  assert.deepEqual(
    staleSuccesses(successes, (s) => (s === "m2" ? [-1] : [])),
    [3],
  );
});

test("staleSuccesses: keeps it while only its own group merged", () => {
  const successes = [{ number: 1, checkedMain: "m1", group: [1, 2, 3] }];
  assert.deepEqual(
    staleSuccesses(successes, () => [2, 3]),
    [],
  );
});
