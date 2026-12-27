// Tests for catchUpTests (scripts/catch-up-tests.ts): which browser tests a
// PR re-runs after a catch-up merge of main, given what the PR touches and
// what main moved by.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  catchUpPick,
  catchUpTests,
  chooseBase,
  COMPARE_CAP,
} from "./catch-up-tests.ts";
import type { Footprint } from "./merge-train/interact.ts";
import type { Selection } from "./select-tests.ts";

const fp = (
  tests: ReadonlySet<string> | "all",
  files: string[] = [],
): Footprint => ({
  files: new Set(files),
  game: true,
  tests,
});
const own: Selection = { kind: "all", reason: "own" };

test("catchUpTests: no shared test means none", () => {
  const got = catchUpTests(fp(new Set(["a"])), fp(new Set(["b"])), own);
  assert.deepEqual(got, { kind: "none" });
});

test("catchUpTests: shared titles only", () => {
  const got = catchUpTests(
    fp(new Set(["a", "b"])),
    fp(new Set(["c", "b"])),
    own,
  );
  assert.deepEqual(got, { kind: "some", titles: ["b"] });
});

test("catchUpTests: all on either side falls back to the PR's own selection", () => {
  assert.equal(catchUpTests(fp("all"), fp(new Set(["b"])), own), own);
  assert.equal(catchUpTests(fp(new Set(["a"])), fp("all"), own), own);
});

test("catchUpTests: a PR that edits a spec falls back to its own selection", () => {
  const pr = fp(new Set(["a"]), ["tests/client.spec.ts", "src/a.ts"]);
  assert.equal(catchUpTests(pr, fp(new Set(["b"])), own), own);
});

test("catchUpTests: a spec main changed re-runs every test the PR reaches", () => {
  // main edited an assertion; the PR's code is not in that spec's footprint
  const delta = fp(new Set(), ["tests/client.spec.ts"]);
  const got = catchUpTests(fp(new Set(["a", "b"])), delta, own);
  assert.deepEqual(got, { kind: "some", titles: ["a", "b"] });
  assert.deepEqual(catchUpTests(fp(new Set()), delta, own), { kind: "none" });
});

const SHA_A = "a".repeat(40);
const SHA_B = "b".repeat(40);
const MERGE_BASE = "c".repeat(40);
const art = (base: string) => JSON.stringify({ pr: 1, head: "h", base });

test("chooseBase: the newest valid artifact wins", () => {
  assert.equal(chooseBase([art(SHA_A), art(SHA_B)], MERGE_BASE), SHA_A);
});

test("chooseBase: missing, malformed or non-SHA artifacts fall through", () => {
  const bad = [undefined, "not json", "{}", "null", art("main"), art("abc")];
  assert.equal(chooseBase([...bad, art(SHA_B)], MERGE_BASE), SHA_B);
  assert.equal(chooseBase(bad, MERGE_BASE), MERGE_BASE);
  assert.equal(chooseBase([], MERGE_BASE), MERGE_BASE);
});

test("catchUpPick: a delta at the compare cap can't be vouched for", () => {
  const delta = Array.from({ length: COMPARE_CAP }, (_, i) => `src/f${i}.ts`);
  const map = [{ title: "t", files: ["src/a.ts"] }];
  const got = catchUpPick(["src/a.ts"], new Set(), delta, map, new Set());
  assert.equal(got.kind, "all");
});

test("catchUpPick: tests both sides load, from the raw file lists", () => {
  const map = [
    { title: "t1", files: ["src/a.ts", "src/b.ts"] },
    { title: "t2", files: ["src/b.ts"] },
    { title: "t3", files: ["src/c.ts"] },
    { title: "t4", files: ["src/d.ts"] },
    { title: "t5", files: ["src/e.ts"] },
  ];
  const got = catchUpPick(
    ["src/a.ts"],
    new Set(),
    ["src/b.ts"],
    map,
    new Set(),
  );
  assert.deepEqual(got, { kind: "some", titles: ["t1"] });
});

test("catchUpPick: main editing a spec re-runs the tests the PR's code reaches", () => {
  const map = [
    { title: "the zoo's gate", files: ["src/game/venues/outdoors/zoo.ts"] },
    { title: "t2", files: ["src/game/other.ts"] },
    { title: "t3", files: ["src/game/third.ts"] },
    { title: "t4", files: ["src/game/fourth.ts"] },
  ];
  const got = catchUpPick(
    ["src/game/venues/outdoors/zoo.ts"],
    new Set(),
    ["tests/client.spec.ts"],
    map,
    new Set(),
  );
  assert.deepEqual(got, { kind: "some", titles: ["the zoo's gate"] });
});
