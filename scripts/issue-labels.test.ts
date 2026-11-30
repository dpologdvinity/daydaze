// Tests for the required-label check that issue-labels.yml runs on every issue.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  MARKER,
  commentBody,
  missingLabels,
  replacedBy,
} from "./issue-labels.ts";

const complete = [
  "bug",
  "area: city",
  "model: sonnet-5.5",
  "effort: medium",
  "priority: ★★",
  "size: S",
  "status: to do",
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
  assert.equal(missingLabels([]).length, 7);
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

/** Runs the script the way issue-labels.yml does: label names as JSON on stdin. */
function run(stdin: string): { status: number | null; stdout: string } {
  const result = spawnSync(
    process.execPath,
    [
      "--experimental-strip-types",
      fileURLToPath(new URL("./issue-labels.ts", import.meta.url)),
    ],
    { input: stdin, encoding: "utf8" },
  );
  return { status: result.status, stdout: result.stdout };
}

test("the script prints nothing for a complete issue, so the workflow deletes its comment", () => {
  assert.deepEqual(run(JSON.stringify(complete)), { status: 0, stdout: "" });
});

test("the script prints the comment when labels are missing", () => {
  const { status, stdout } = run(JSON.stringify(["bug"]));
  assert.equal(status, 0);
  assert.ok(stdout.startsWith(MARKER));
  assert.match(stdout, /priority/);
});

test("the script fails on malformed input instead of printing nothing", () => {
  for (const bad of [
    "not json",
    JSON.stringify(["bug", 3]),
    JSON.stringify({}),
  ]) {
    const { status, stdout } = run(bad);
    assert.notEqual(status, 0, bad);
    assert.equal(stdout, "", bad);
  }
});

test("a status label is required", () => {
  const missing = missingLabels(
    complete.filter((l) => !l.startsWith("status: ")),
  );
  assert.equal(missing.length, 1);
  assert.match(missing[0] ?? "", /status/);
});

test("adding a label replaces the others in its one-only group", () => {
  const names = [...complete, "priority: ★★★", "status: in progress"];
  assert.deepEqual(replacedBy("priority: ★★★", names), ["priority: ★★"]);
  assert.deepEqual(replacedBy("status: in progress", names), ["status: to do"]);
  assert.deepEqual(replacedBy("size: S", complete), []);
});

test("labels outside the one-only groups replace nothing", () => {
  const names = [...complete, "area: net", "skill: tdd", "skill: performance"];
  assert.deepEqual(replacedBy("area: net", names), []);
  assert.deepEqual(replacedBy("skill: tdd", names), []);
  assert.deepEqual(replacedBy("bug", names), []);
});
