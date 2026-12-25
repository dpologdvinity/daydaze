// Tests for the required-label check that issue-labels.yml runs on every issue.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  isLabelEvent,
  isStaleInput,
  isStringArray,
  MARKER,
  commentBody,
  missingLabels,
  staleLabels,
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

test("in a group with two labels, the one added last stays", () => {
  const names = [...complete, "priority: ★★★"];
  const events = [
    { label: "priority: ★★★", at: "2026-11-30T10:00:05Z" },
    { label: "priority: ★★", at: "2026-11-30T10:00:01Z" },
  ];
  assert.deepEqual(staleLabels(names, events), ["priority: ★★"]);
});

test("a label added again counts from its latest addition", () => {
  const names = ["status: to do", "status: in progress"];
  const events = [
    { label: "status: to do", at: "2026-11-30T09:00:00Z" },
    { label: "status: in progress", at: "2026-11-30T10:00:00Z" },
    { label: "status: to do", at: "2026-11-30T11:00:00Z" },
  ];
  assert.deepEqual(staleLabels(names, events), ["status: in progress"]);
});

test("a group with one label, or labels outside the groups, keep everything", () => {
  const names = [...complete, "area: net", "skill: tdd", "skill: performance"];
  assert.deepEqual(staleLabels(names, []), []);
});

test("a group never ends up empty, even with no addition events", () => {
  const stale = staleLabels(["size: S", "size: M"], []);
  assert.equal(stale.length, 1);
});

test("two additions in the same second: the later event id wins", () => {
  const names = ["priority: ★★", "priority: ★"];
  const events = [
    { label: "priority: ★", at: "2026-11-30T10:00:00Z", id: 101 },
    { label: "priority: ★★", at: "2026-11-30T10:00:00Z", id: 102 },
  ];
  assert.deepEqual(staleLabels(names, events), ["priority: ★"]);
});

test("isStringArray accepts only arrays of strings", () => {
  assert.equal(isStringArray(["a", "b"]), true);
  assert.equal(isStringArray([]), true);
  assert.equal(isStringArray(["a", 1]), false);
  assert.equal(isStringArray("a"), false);
});

test("isLabelEvent needs a string label and at, and a numeric id when present", () => {
  assert.equal(isLabelEvent({ label: "x", at: "t" }), true);
  assert.equal(isLabelEvent({ label: "x", at: "t", id: 4 }), true);
  assert.equal(isLabelEvent({ label: "x", at: "t", id: "4" }), false);
  assert.equal(isLabelEvent({ label: 1, at: "t" }), false);
  assert.equal(isLabelEvent({ label: "x" }), false);
  assert.equal(isLabelEvent({ at: "t" }), false);
  assert.equal(isLabelEvent(null), false);
  assert.equal(isLabelEvent("x"), false);
});

test("isStaleInput needs a label list and well-formed events", () => {
  const ok = { labels: ["a"], events: [{ label: "a", at: "t" }] };
  assert.equal(isStaleInput(ok), true);
  assert.equal(isStaleInput({ ...ok, events: [{ label: 1 }] }), false);
  assert.equal(isStaleInput({ ...ok, events: "no" }), false);
  assert.equal(isStaleInput({ ...ok, labels: [1] }), false);
  assert.equal(isStaleInput({ events: [] }), false);
  assert.equal(isStaleInput({ labels: [] }), false);
  assert.equal(isStaleInput(null), false);
});
