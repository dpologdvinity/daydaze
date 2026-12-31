// seededRand backs the face's pigment passes: two streams from one seed must
// match (so the multiply and overlay passes paint the same blotches), and
// different seeds must differ.
import assert from "node:assert/strict";
import { test } from "node:test";
import { seededRand } from "./faceCanvas.ts";

const take = (r: () => number, n: number) => Array.from({ length: n }, r);

test("seededRand repeats for the same seed and stays in (0, 1)", () => {
  const a = take(seededRand(4242), 50);
  assert.deepEqual(a, take(seededRand(4242), 50));
  assert.ok(a.every((v) => v > 0 && v < 1));
});

test("seededRand differs by seed and advances within a stream", () => {
  assert.notDeepEqual(take(seededRand(1), 5), take(seededRand(2), 5));
  const r = seededRand(4242);
  assert.notEqual(r(), r());
});
