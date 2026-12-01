// Tests for catchUpTests (scripts/catch-up-tests.ts): which browser tests a
// PR re-runs after a catch-up merge of main, given what the PR touches and
// what main moved by.
import assert from "node:assert/strict";
import { test } from "node:test";
import { catchUpTests } from "./catch-up-tests.ts";
import type { Footprint } from "./merge-train/interact.ts";
import type { Selection } from "./select-tests.ts";

const fp = (tests: ReadonlySet<string> | "all"): Footprint => ({
  files: new Set(),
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
