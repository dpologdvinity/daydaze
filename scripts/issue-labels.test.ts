// Tests for the required-label check that issue-labels.yml runs on every issue.
import assert from "node:assert/strict";
import { test } from "node:test";
import { MARKER, commentBody, missingLabels } from "./issue-labels.ts";

const complete = [
  "bug",
  "area: city",
  "model: sonnet-5.5",
  "effort: medium",
  "priority: ★★",
  "size: S",
];

test("an issue with every required label passes", () => {
  assert.deepEqual(missingLabels(complete), []);
});

test("optional labels and a second area are fine", () => {
  assert.deepEqual(
    missingLabels([...complete, "area: net", "18+", "blocked", "skill: tdd"]),
    [],
  );
});

test("an unlabeled issue lists every required group", () => {
  assert.equal(missingLabels([]).length, 6);
});

test("a missing priority and size are named", () => {
  const missing = missingLabels(
    complete.filter((l) => !/^(priority|size):/.test(l)),
  );
  assert.equal(missing.length, 2);
  assert.match(missing[0] ?? "", /priority/);
  assert.match(missing[1] ?? "", /size/);
});

test("two labels where exactly one is allowed are flagged", () => {
  const missing = missingLabels([...complete, "model: gpt-6-sol"]);
  assert.equal(missing.length, 1);
  assert.match(missing[0] ?? "", /exactly one `model: \*`.*has 2/);
});

test("a type label is required", () => {
  const missing = missingLabels(complete.filter((l) => l !== "bug"));
  assert.equal(missing.length, 1);
  assert.match(missing[0] ?? "", /type/);
});

test("the comment carries the marker and lists each missing label", () => {
  const body = commentBody(["one thing", "another"]);
  assert.ok(body.startsWith(MARKER));
  assert.match(body, /^- one thing$/m);
  assert.match(body, /^- another$/m);
});
