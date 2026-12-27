// Tests for scripts/shots/shot-carry-over.ts and shot-carry-over.sh: when a PR's
// screenshot approval survives a catch-up merge of main (same PR diff, and
// nothing main brought in can change the PR's shots), and that every failure
// of the lookup falls back to a fresh capture instead of a pass. A stub `gh`
// stands in for GitHub.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { COMPARE_CAP } from "../ci/catch-up-tests.ts";
import { MAX_SHOTS } from "./pr-shots.ts";
import {
  canCarryOver,
  carryDecision,
  parseApproval,
  readApproved,
  trustedRuns,
} from "./shot-carry-over.ts";

const approved = [{ patchId: "abc", runId: 42 }];
const known = ["plaza", "city-day", "karaoke"];

test("canCarryOver: same patch, delta shows none of the PR's shots", () => {
  const got = canCarryOver({
    patchId: "abc",
    approved,
    prShots: ["plaza"],
    deltaShots: ["city-day"],
  });
  assert.equal(got, 42);
});

test("canCarryOver: delta touches a PR shot", () => {
  const got = canCarryOver({
    patchId: "abc",
    approved,
    prShots: ["plaza", "karaoke"],
    deltaShots: ["karaoke"],
  });
  assert.equal(got, undefined);
});

test("canCarryOver: the PR's own diff changed", () => {
  const got = canCarryOver({
    patchId: "def",
    approved,
    prShots: ["plaza"],
    deltaShots: [],
  });
  assert.equal(got, undefined);
});

test("canCarryOver: no approved runs", () => {
  const got = canCarryOver({
    patchId: "abc",
    approved: [],
    prShots: ["plaza"],
    deltaShots: [],
  });
  assert.equal(got, undefined);
});

test("canCarryOver: an empty patch id never matches", () => {
  const got = canCarryOver({
    patchId: "",
    approved: [{ patchId: "", runId: 1 }],
    prShots: ["plaza"],
    deltaShots: [],
  });
  assert.equal(got, undefined);
});

test("carryDecision: maps the files main brought in to shots", () => {
  const go = (delta: string[]) =>
    carryDecision("abc", ["plaza"], delta, approved, known);
  assert.equal(go(["src/client/city/Foo.tsx"]), 42);
  assert.equal(go(["src/client/avatar/Doll.tsx"]), undefined);
  assert.equal(go(["README.md"]), 42);
});

test("carryDecision: an unmapped input alongside a disjoint shot forces a fresh capture", () => {
  assert.equal(
    carryDecision(
      "abc",
      ["plaza"],
      ["src/client/city/Foo.tsx", "public/textures/wall.webp"],
      approved,
      known,
    ),
    undefined,
  );
});

test("carryDecision: the client browser spec is safe but shared test helpers are not", () => {
  const go = (file: string) =>
    carryDecision("abc", ["plaza"], [file], approved, known);
  assert.equal(go("tests/city.spec.ts"), 42);
  assert.equal(go("tests/venues.spec.ts"), 42);
  assert.equal(go("tests/client-helpers.ts"), undefined);
  assert.equal(go("tests/dock.ts"), undefined);
});

test("carryDecision: a delta that changes how shots are captured can't vouch", () => {
  const go = (file: string) =>
    carryDecision("abc", ["plaza"], [file], approved, known);
  for (const file of [
    "scripts/shots/screenshots.ts",
    "scripts/wait-for-frames.ts",
    "scripts/shots/shot-plan.ts",
    "scripts/shots/pr-shots.ts",
    ".github/workflows/pr-screenshots.yml",
    ".github/workflows/screenshots.yml",
    "package-lock.json",
    "vite.config.ts",
  ])
    assert.equal(go(file), undefined, file);
  // other scripts and docs leave the capture alone
  assert.equal(go("scripts/shots/record.ts"), 42);
  assert.equal(go("docs/guides/dev-tools.md"), 42);
});

test("carryDecision: a delta cut off at the compare cap shows every shot", () => {
  const files = Array.from({ length: COMPARE_CAP }, (_, i) => `docs/${i}.md`);
  assert.equal(
    carryDecision("abc", ["plaza"], files, approved, known),
    undefined,
  );
});

test("carryDecision: a PR as big as the compare cap can't vouch for its patch id", () => {
  const go = (n: number) =>
    carryDecision("abc", ["plaza"], [], approved, known, n);
  assert.equal(go(COMPARE_CAP - 1), 42);
  assert.equal(go(COMPARE_CAP), undefined);
});

test("carryDecision: a delta whose shots were capped can't vouch", () => {
  const files = Array.from(
    { length: MAX_SHOTS + 1 },
    (_, i) => `src/client/rooms/room${i}/a.tsx`,
  );
  const rooms = files.map((_, i) => `room${i}`);
  assert.equal(
    carryDecision("abc", ["plaza"], files, approved, [...known, ...rooms]),
    undefined,
  );
});

test("parseApproval: accepts the uploaded JSON, rejects anything else", () => {
  assert.deepEqual(parseApproval('{"patchId":"abc","shots":["a","b"]}'), {
    patchId: "abc",
    shots: ["a", "b"],
  });
  for (const bad of [
    "",
    "not json",
    "null",
    "[]",
    '{"patchId":"","shots":["a"]}',
    '{"patchId":"abc"}',
    '{"patchId":"abc","shots":[1]}',
  ])
    assert.equal(parseApproval(bad), undefined, bad);
});

test("readApproved: reads run folders newest first, skips bad or short ones", () => {
  const dir = mkdtempSync(join(tmpdir(), "approvals-"));
  try {
    const put = (run: string, text: string) => {
      mkdirSync(join(dir, run));
      writeFileSync(join(dir, run, "shot-approval.json"), text);
    };
    put("5", '{"patchId":"p5","shots":["plaza","karaoke"]}');
    put("9", '{"patchId":"p9","shots":["plaza"]}');
    put("7", "garbage");
    put("8", '{"patchId":"p8","shots":["karaoke"]}');
    mkdirSync(join(dir, "6"));
    assert.deepEqual(readApproved(dir, ["plaza", "karaoke"]), [
      { patchId: "p5", runId: 5 },
    ]);
    assert.deepEqual(readApproved(dir, ["plaza"]), [
      { patchId: "p9", runId: 9 },
      { patchId: "p5", runId: 5 },
    ]);
    assert.deepEqual(readApproved(join(dir, "missing"), ["plaza"]), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("trustedRuns: only this repo's pr-screenshots runs at p1 for this PR", () => {
  const json = runsJson(
    apiRun({ id: 1 }),
    apiRun({ id: 2, head_sha: "older" }),
    apiRun({ id: 3, head_repository: { full_name: "evil/repo" } }),
    apiRun({ id: 4, path: ".github/workflows/other.yml" }),
    apiRun({ id: 5, pull_requests: [{ number: 8 }] }),
    apiRun({ id: 6, pull_requests: [] }),
    apiRun({ id: 7, head_repository: null }),
    { id: "8" },
  );
  assert.deepEqual(trustedRuns(json, "owner/repo", "p1", 7), [1, 6]);
  assert.deepEqual(trustedRuns("garbage", "owner/repo", "p1", 7), []);
  assert.deepEqual(trustedRuns("{}", "owner/repo", "p1", 7), []);
});

// ---- shot-carry-over.sh with a stub gh ----

const SCRIPT = fileURLToPath(new URL("./shot-carry-over.sh", import.meta.url));
const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
/** The diff of the PR's own changes, whose patch id the stub serves. */
const DIFF = `diff --git a/src/client/avatar/Doll.tsx b/src/client/avatar/Doll.tsx
--- a/src/client/avatar/Doll.tsx
+++ b/src/client/avatar/Doll.tsx
@@ -1,1 +1,1 @@
-old
+new
`;

/** Runs the script with a `gh` made from `body` (bash); returns stdout lines. */
function run(body: string, extra: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), "carry-"));
  try {
    writeFileSync(join(dir, "diff.txt"), DIFF);
    for (const [name, text] of Object.entries(extra))
      writeFileSync(join(dir, name), text);
    const gh = join(dir, "gh");
    writeFileSync(gh, `#!/usr/bin/env bash\nD=${dir}\n${body}\n`);
    chmodSync(gh, 0o755);
    const result = spawnSync("bash", [SCRIPT, "head-sha", "plaza"], {
      encoding: "utf8",
      cwd: REPO_ROOT,
      env: {
        ...process.env,
        PATH: `${dir}:${process.env.PATH ?? ""}`,
        GH_REPO: "owner/repo",
        HEAD_REF: "feat/x",
        PR: "7",
        APPROVALS: join(dir, "approvals"),
      },
    });
    return {
      status: result.status,
      lines: result.stdout.split("\n").filter(Boolean),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** One workflow_runs entry as the API returns it. */
const apiRun = (over: Record<string, unknown> = {}) => ({
  id: 42,
  path: ".github/workflows/pr-screenshots.yml",
  head_sha: "p1",
  head_repository: { full_name: "owner/repo" },
  pull_requests: [{ number: 7 }],
  ...over,
});
const runsJson = (...runs: object[]) => JSON.stringify({ workflow_runs: runs });

/** A gh for a merge head (parents p1, p2) with one earlier approved run. */
const compareJson = (opts: { delta: string; renamedFrom?: string }) =>
  JSON.stringify({
    files: opts.delta.split(" ").map((filename, i) => ({
      filename,
      ...(i === 0 && opts.renamedFrom
        ? { previous_filename: opts.renamedFrom }
        : {}),
    })),
  });

const mergeHead = (opts: {
  delta: string;
  /** Old path of a file main renamed to the first `delta` entry. */
  renamedFrom?: string;
  approvalPatch: string;
  runs?: string;
  /** How many files the PR itself changes (default 3). */
  prFiles?: number;
  /** File in the stub dir served as the diff p2...head (default DIFF). */
  headDiff?: string;
}) => `
Q=; prev=; for a in "$@"; do [ "$prev" = -q ] && Q=$a; prev=$a; done
case "$*" in
  *"commits/head-sha"*) echo "p1 p2" ;;
  *"compare/p2...main"*) echo ahead ;;
  *"Accept: application/vnd.github.diff"*"compare/p2...head-sha"*) cat $D/${opts.headDiff ?? "diff.txt"} ;;
  *"pulls/7/files"*) seq 1 ${opts.prFiles ?? 3} | sed 's|^|src/f|' ;;
  *"compare/p1...p2"*) printf '%s' '${compareJson(opts)}' | jq -r "$Q" ;;
  *"actions/runs?"*) echo '${opts.runs ?? runsJson(apiRun())}' ;;
  "run download 42"*)
    args="$*"
    d=\${args##*-D }
    mkdir -p "$d"
    echo '{"patchId":"${opts.approvalPatch}","shots":["plaza"]}' > "$d/shot-approval.json" ;;
  *) echo "unexpected gh $*" >&2; exit 1 ;;
esac`;

/** The patch id git computes for DIFF, as the script must print it. */
const patchId = (() => {
  const r = spawnSync("git", ["patch-id", "--stable"], {
    input: DIFF,
    encoding: "utf8",
  });
  return r.stdout.split(" ")[0] ?? "";
})();

test("sh: a merge head with an unchanged diff and no shared shot carries over", () => {
  const got = run(
    mergeHead({ delta: "src/client/city/Foo.tsx", approvalPatch: patchId }),
  );
  assert.equal(got.status, 0);
  assert.deepEqual(got.lines, [`patch-id=${patchId}`, "carried=42"]);
});

test("sh: a file main renamed away from a PR shot's room captures fresh", () => {
  const got = run(
    mergeHead({
      delta: "src/client/city/Foo.tsx",
      renamedFrom: "src/client/avatar/Doll.tsx",
      approvalPatch: patchId,
    }),
  );
  assert.deepEqual(got.lines, [`patch-id=${patchId}`]);
});

test("sh: an edit made inside the merge commit captures fresh", () => {
  const edited = `${DIFF}diff --git a/src/client/avatar/Hair.tsx b/src/client/avatar/Hair.tsx
--- a/src/client/avatar/Hair.tsx
+++ b/src/client/avatar/Hair.tsx
@@ -1,1 +1,1 @@
-a
+b
`;
  const editedId =
    spawnSync("git", ["patch-id", "--stable"], {
      input: edited,
      encoding: "utf8",
    }).stdout.split(" ")[0] ?? "";
  const got = run(
    mergeHead({
      delta: "src/client/city/Foo.tsx",
      approvalPatch: patchId,
      headDiff: "edited.txt",
    }),
    { "edited.txt": edited },
  );
  assert.notEqual(editedId, patchId);
  assert.deepEqual(got.lines, [`patch-id=${editedId}`]);
});

test("sh: a PR as big as the compare cap captures fresh", () => {
  const got = run(
    mergeHead({
      delta: "src/client/city/Foo.tsx",
      approvalPatch: patchId,
      prFiles: COMPARE_CAP,
    }),
  );
  assert.deepEqual(got.lines, [`patch-id=${patchId}`]);
});

test("sh: a delta that touches a PR shot captures fresh", () => {
  const got = run(
    mergeHead({ delta: "src/client/avatar/X.tsx", approvalPatch: patchId }),
  );
  assert.deepEqual(got.lines, [`patch-id=${patchId}`]);
});

test("sh: a changed PR diff captures fresh", () => {
  const got = run(
    mergeHead({ delta: "src/client/city/Foo.tsx", approvalPatch: "other" }),
  );
  assert.deepEqual(got.lines, [`patch-id=${patchId}`]);
});

test("sh: an approval of an older head than p1 captures fresh", () => {
  const got = run(
    mergeHead({
      delta: "src/client/city/Foo.tsx",
      approvalPatch: patchId,
      runs: runsJson(apiRun({ head_sha: "older" })),
    }),
  );
  assert.deepEqual(got.lines, [`patch-id=${patchId}`]);
});

test("sh: a fork's run on a same-named branch captures fresh", () => {
  const got = run(
    mergeHead({
      delta: "src/client/city/Foo.tsx",
      approvalPatch: patchId,
      runs: runsJson(apiRun({ head_repository: { full_name: "evil/repo" } })),
    }),
  );
  assert.deepEqual(got.lines, [`patch-id=${patchId}`]);
});

test("sh: a plain head reports only its patch id", () => {
  const got = run(`
case "$*" in
  *"commits/head-sha"*) echo "p1" ;;
  *"Accept: application/vnd.github.diff"*) cat $D/diff.txt ;;
  *) echo "unexpected gh $*" >&2; exit 1 ;;
esac`);
  assert.equal(got.status, 0);
  assert.deepEqual(got.lines, [`patch-id=${patchId}`]);
});

test("sh: a failing GitHub API prints nothing and never passes", () => {
  const got = run("echo boom >&2; exit 1");
  assert.equal(got.status, 0);
  assert.deepEqual(got.lines, []);
});

test("sh: a failing run lookup still reports the patch id, never carried", () => {
  const got = run(`
case "$*" in
  *"commits/head-sha"*) echo "p1 p2" ;;
  *"compare/p2...main"*) echo ahead ;;
  *"Accept: application/vnd.github.diff"*) cat $D/diff.txt ;;
  *) echo boom >&2; exit 1 ;;
esac`);
  assert.deepEqual(got.lines, [`patch-id=${patchId}`]);
});
