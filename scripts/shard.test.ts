// Tests for round-robin Playwright browser test sharding (scripts/shard.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import { computeShardGrep, extractTestTitles } from "./shard.ts";

test("extractTestTitles reads test titles in definition order", () => {
  const titles = extractTestTitles("tests/dream-city.spec.ts");
  assert.deepEqual(titles.slice(0, 3), [
    "dream city: architecture loads across distinct streets and keeps venue doors",
    "dream city: Realistic loads scanned occlusion and daytime glass reflections",
    "dream city: renders when the daytime reflection asset fails",
  ]);
});

test("computeShardGrep distributes tests modulo shard index", () => {
  const titles = ["test A", "test B", "test C", "test D", "test E"];
  const r1 = computeShardGrep(titles, 1, 4);
  const r2 = computeShardGrep(titles, 2, 4);
  const r3 = computeShardGrep(titles, 3, 4);
  const r4 = computeShardGrep(titles, 4, 4);

  assert.equal(r1.test("test A"), true);
  assert.equal(r1.test("test E"), true);
  assert.equal(r1.test("test B"), false);

  assert.equal(r2.test("test B"), true);
  assert.equal(r2.test("test A"), false);

  assert.equal(r3.test("test C"), true);
  assert.equal(r4.test("test D"), true);
});

test("computeShardGrep filters with baseGrep when supplied", () => {
  const titles = ["alpha", "beta", "gamma", "delta"];
  // baseGrep matches only alpha and delta
  const baseGrep = "alpha|delta";
  const r1 = computeShardGrep(titles, 1, 2, baseGrep);
  const r2 = computeShardGrep(titles, 2, 2, baseGrep);

  assert.equal(r1.test("alpha"), true);
  assert.equal(r1.test("delta"), false);
  assert.equal(r2.test("delta"), true);
  assert.equal(r2.test("alpha"), false);
});

test("computeShardGrep returns non-matching regex when shard has no tests", () => {
  const titles = ["only-one"];
  const r2 = computeShardGrep(titles, 2, 4);
  assert.equal(r2.test("only-one"), false);
  assert.equal(r2.test("anything"), false);
});

test("computeShardGrep escapes special regex characters in titles", () => {
  const titles = ["door (open)? [100%]", "normal"];
  const r1 = computeShardGrep(titles, 1, 1);
  assert.equal(r1.test("door (open)? [100%]"), true);
  assert.equal(r1.test("door open 100%"), false);
});
