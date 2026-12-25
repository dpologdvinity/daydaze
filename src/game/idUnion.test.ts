// unionIds appends only new ids and keeps identity when nothing changes.
import assert from "node:assert/strict";
import test from "node:test";
import { unionIds } from "./idUnion.ts";

test("unionIds appends new ids once and returns the same array otherwise", () => {
  const current = ["a", "b"];
  assert.equal(unionIds(current, ["b"]), current);
  assert.equal(unionIds(current, []), current);
  assert.deepEqual(unionIds(current, ["c", "c", "a"]), ["a", "b", "c"]);
});
