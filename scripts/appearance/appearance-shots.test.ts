// Checks that shard selection covers the catalog exactly once.
import assert from "node:assert/strict";
import test from "node:test";
import { appearanceCases } from "../../src/client/avatar/appearanceCases.ts";
import { selectCases } from "./appearance-shots.ts";

test("shards cover both builds and every case once", () => {
  const cases = appearanceCases();
  const shards = Array.from({ length: 13 }, (_, i) =>
    selectCases(cases, i, 13),
  );
  assert.deepEqual(
    shards
      .flat()
      .map((c) => c.id)
      .sort(),
    cases.map((c) => c.id).sort(),
  );
  assert.ok(
    Math.max(...shards.map((shard) => shard.length)) -
      Math.min(...shards.map((shard) => shard.length)) <=
      1,
  );
});

test("invalid shard settings or smoke case IDs fail", () => {
  const cases = appearanceCases();
  for (const [index, count] of [
    [0, 0],
    [2, 2],
    [-1, 2],
    [0, 1.5],
  ])
    assert.throws(() => selectCases(cases, index, count));
  assert.throws(() => selectCases(cases, 0, 1, ["unknown"]));
  assert.deepEqual(
    selectCases(cases, 0, 1, ["feminine-gait-natural"]).map((c) => c.id),
    ["feminine-gait-natural"],
  );
});
